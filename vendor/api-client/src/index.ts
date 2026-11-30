import type {
  ApiResponse,
  AuthSession,
  AuthUser,
  AddressDto,
  BookingDto,
  CartDto,
  CategoryDto,
  DashboardSummary,
  InvoiceDto,
  NotificationDto,
  OrderDto,
  PageMeta,
  Paginated,
  PartnerEarningsSummary,
  PartnerSummaryDto,
  ProductDto,
  TrackingSnapshotDto,
  TransportQuotationDto,
  VehicleDto,
} from "@flp/shared-types";

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  getRefreshToken?: () => string | null | Promise<string | null>;
  onTokens?: (tokens: { accessToken: string; refreshToken: string } | null) => void;
  onUnauthorized?: () => void;
  /** Extra headers (e.g. x-device-id) attached to every request. */
  defaultHeaders?: Record<string, string>;
  fetchImpl?: typeof fetch;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code = "REQUEST_FAILED",
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

function toQuery(query?: Query): string {
  if (!query) return "";
  const parts = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

export class ApiClient {
  private refreshPromise: Promise<boolean> | null = null;

  constructor(private readonly options: ApiClientOptions) {}

  get baseUrl(): string {
    return this.options.baseUrl.replace(/\/$/, "");
  }

  private fetch(input: string, init?: RequestInit): Promise<Response> {
    const impl = this.options.fetchImpl ?? fetch;
    return impl(input, init);
  }

  private async headers(extra?: Record<string, string>): Promise<Record<string, string>> {
    const token = await this.options.getAccessToken?.();
    return {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...this.options.defaultHeaders,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  }

  async request<T>(method: string, path: string, body?: unknown, query?: Query, retried = false): Promise<T> {
    const res = await this.fetch(`${this.baseUrl}${path}${toQuery(query)}`, {
      method,
      headers: await this.headers(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (res.status === 401 && !retried && this.refreshPromise !== null) {
      const refreshed = await this.refreshPromise;
      if (refreshed) return this.request<T>(method, path, body, query, true);
    }

    if (res.status === 401 && !retried && (await this.options.getRefreshToken?.())) {
      const ok = await this.refresh();
      if (ok) return this.request<T>(method, path, body, query, true);
      this.options.onUnauthorized?.();
      throw new ApiError("Session expired. Please sign in again.", 401, "UNAUTHORIZED");
    }

    let payload: ApiResponse<T> | null = null;
    try {
      payload = (await res.json()) as ApiResponse<T>;
    } catch {
      payload = null;
    }

    if (!res.ok || !payload || payload.success === false) {
      const err = payload && payload.success === false ? payload.error : undefined;
      throw new ApiError(err?.message ?? `Request failed with status ${res.status}`, res.status, err?.code, err?.details);
    }
    return payload.data;
  }

  private async refresh(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = (async () => {
      try {
        const refreshToken = await this.options.getRefreshToken?.();
        if (!refreshToken) return false;
        const res = await this.fetch(`${this.baseUrl}/api/v1/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const json = (await res.json()) as ApiResponse<AuthSession>;
        if (!json.success) return false;
        this.options.onTokens?.({ accessToken: json.data.accessToken, refreshToken: json.data.refreshToken });
        return true;
      } catch {
        return false;
      } finally {
        setTimeout(() => {
          this.refreshPromise = null;
        }, 0);
      }
    })();
    return this.refreshPromise;
  }

  // --------------------------------------------------------------- auth
  login(body: { email: string; password: string }) {
    return this.request<AuthSession>("POST", "/api/v1/auth/login", body);
  }
  requestOtp(body: { phone: string; purpose?: "LOGIN" | "REGISTER" }) {
    return this.request<{ sent: boolean; expiresInSeconds: number; devOtp?: string }>("POST", "/api/v1/auth/otp/request", body);
  }
  verifyOtp(body: { phone: string; otp: string; purpose?: "LOGIN" | "REGISTER" }) {
    return this.request<AuthSession>("POST", "/api/v1/auth/otp/verify", body);
  }
  register(body: Record<string, unknown>) {
    return this.request<AuthSession>("POST", "/api/v1/auth/register", body);
  }
  logout(refreshToken: string) {
    return this.request<{ success: boolean }>("POST", "/api/v1/auth/logout", { refreshToken });
  }
  me() {
    return this.request<AuthUser>("GET", "/api/v1/auth/me");
  }
  forgotPassword(email: string) {
    return this.request<{ sent: boolean }>("POST", "/api/v1/auth/forgot-password", { email });
  }
  resetPassword(body: { token: string; password: string }) {
    return this.request<{ success: boolean }>("POST", "/api/v1/auth/reset-password", body);
  }

  // ---------------------------------------------------------- dashboard
  dashboard() {
    return this.request<DashboardSummary>("GET", "/api/v1/reports/dashboard");
  }

  // ----------------------------------------------------------- catalogue
  categories(query?: Query) {
    return this.request<CategoryDto[]>("GET", "/api/v1/categories", undefined, query);
  }
  products(query?: Query) {
    return this.request<Paginated<ProductDto>>("GET", "/api/v1/products", undefined, query).then((r) => r);
  }
  product(id: string) {
    return this.request<ProductDto>("GET", `/api/v1/products/${id}`);
  }

  // ---------------------------------------------------------------- cart
  cart() {
    return this.request<CartDto>("GET", "/api/v1/cart");
  }
  addToCart(productId: string, quantity: number) {
    return this.request<CartDto>("POST", "/api/v1/cart/items", { productId, quantity });
  }
  updateCartItem(itemId: string, quantity: number) {
    return this.request<CartDto>("PATCH", `/api/v1/cart/items/${itemId}`, { quantity });
  }
  removeCartItem(itemId: string) {
    return this.request<CartDto>("DELETE", `/api/v1/cart/items/${itemId}`);
  }
  applyCoupon(code: string) {
    return this.request<CartDto>("POST", "/api/v1/cart/coupon", { code });
  }

  // -------------------------------------------------------------- orders
  checkout(body: Record<string, unknown>) {
    return this.request<OrderDto>("POST", "/api/v1/orders/checkout", body);
  }
  orders(query?: Query) {
    return this.request<Paginated<OrderDto>>("GET", "/api/v1/orders", undefined, query);
  }
  order(id: string) {
    return this.request<OrderDto>("GET", `/api/v1/orders/${id}`);
  }
  cancelOrder(id: string, reason: string) {
    return this.request<OrderDto>("POST", `/api/v1/orders/${id}/cancel`, { reason });
  }
  updateOrderStatus(id: string, status: string, note?: string) {
    return this.request<OrderDto>("PATCH", `/api/v1/orders/${id}/status`, { status, note });
  }

  // ------------------------------------------------------------ bookings
  vehicleCategories() {
    return this.request<Array<{ id: string; name: string; code: string; capacityKg: number; baseFarePaise: number; perKmPaise: number }>>(
      "GET",
      "/api/v1/vehicles/categories",
    );
  }
  estimateBooking(body: Record<string, unknown>) {
    return this.request<{
      distanceKm: number;
      durationMinutes: number;
      baseFarePaise: number;
      distanceFarePaise: number;
      weightFarePaise: number;
      loadingChargePaise: number;
      waitingChargePaise: number;
      platformFeePaise: number;
      taxPaise: number;
      totalPaise: number;
      partnerEarningPaise: number;
      platformCommissionPaise: number;
    }>("POST", "/api/v1/bookings/estimate", body);
  }
  createBooking(body: Record<string, unknown>) {
    return this.request<BookingDto>("POST", "/api/v1/bookings", body);
  }
  bookings(query?: Query) {
    return this.request<Paginated<BookingDto>>("GET", "/api/v1/bookings", undefined, query);
  }
  booking(id: string) {
    return this.request<BookingDto>("GET", `/api/v1/bookings/${id}`);
  }
  /** Customer-only operational OTPs, used to release cargo and confirm delivery. */
  bookingOtps(id: string) {
    return this.request<{ pickupOtp: string | null; deliveryOtp: string | null }>("GET", `/api/v1/bookings/${id}/otp`);
  }
  cancelBooking(id: string, reason: string) {
    return this.request<BookingDto>("POST", `/api/v1/bookings/${id}/cancel`, { reason });
  }
  updateBookingStatus(id: string, status: string, otp?: string) {
    return this.request<BookingDto>("PATCH", `/api/v1/bookings/${id}/status`, { status, otp });
  }
  assignPartner(bookingId: string, body: { partnerId: string; vehicleId: string; note?: string }) {
    return this.request<BookingDto>("POST", `/api/v1/bookings/${bookingId}/assign`, body);
  }
  trackingForBooking(id: string) {
    return this.request<TrackingSnapshotDto>("GET", `/api/v1/tracking/booking/${id}`);
  }
  activeTracking() {
    return this.request<TrackingSnapshotDto[]>("GET", "/api/v1/tracking/active");
  }

  // ------------------------------------------------------------ partners
  partnerRequests(query?: Query) {
    return this.request<Paginated<BookingDto>>("GET", "/api/v1/partners/me/requests", undefined, query);
  }
  partnerTrips(query?: Query) {
    return this.request<Paginated<BookingDto>>("GET", "/api/v1/partners/me/trips", undefined, query);
  }
  partnerEarnings() {
    return this.request<PartnerEarningsSummary>("GET", "/api/v1/partners/me/earnings");
  }
  respondToOffer(bookingId: string, action: "ACCEPT" | "REJECT", reason?: string) {
    return this.request<BookingDto>("POST", `/api/v1/partners/me/offers/${bookingId}/respond`, { action, reason });
  }
  setAvailability(body: { isOnline: boolean; latitude?: number; longitude?: number }) {
    return this.request<{ isOnline: boolean }>("PATCH", "/api/v1/partners/me/availability", body);
  }
  myProfile() {
    return this.request<PartnerSummaryDto>("GET", "/api/v1/partners/me");
  }
  myVehicles() {
    return this.request<VehicleDto[]>("GET", "/api/v1/partners/me/vehicles");
  }
  addVehicle(body: Record<string, unknown>) {
    return this.request<VehicleDto>("POST", "/api/v1/partners/me/vehicles", body);
  }
  uploadDocument(body: Record<string, unknown>) {
    return this.request<{ id: string; status: string }>("POST", "/api/v1/partners/me/documents", body);
  }
  myDocuments() {
    return this.request<Array<{ id: string; type: string; status: string; fileUrl: string; rejectionReason?: string | null }>>(
      "GET",
      "/api/v1/partners/me/documents",
    );
  }
  onboarding(body: Record<string, unknown>) {
    return this.request<PartnerSummaryDto>("POST", "/api/v1/partners/me/onboarding", body);
  }

  // ---------------------------------------------------------- quotations
  quotations(query?: Query) {
    return this.request<Paginated<TransportQuotationDto>>("GET", "/api/v1/quotations", undefined, query);
  }
  requestQuotation(body: Record<string, unknown>) {
    return this.request<TransportQuotationDto>("POST", "/api/v1/quotations", body);
  }
  respondQuotation(id: string, body: Record<string, unknown>) {
    return this.request<TransportQuotationDto>("POST", `/api/v1/quotations/${id}/respond`, body);
  }
  acceptQuotation(id: string) {
    return this.request<TransportQuotationDto>("POST", `/api/v1/quotations/${id}/accept`);
  }

  // ------------------------------------------------------------- finance
  invoices(query?: Query) {
    return this.request<Paginated<InvoiceDto>>("GET", "/api/v1/invoices", undefined, query);
  }
  notifications() {
    return this.request<Paginated<NotificationDto>>("GET", "/api/v1/notifications");
  }
  markNotificationRead(id: string) {
    return this.request<{ success: boolean }>("POST", `/api/v1/notifications/${id}/read`);
  }
  addresses() {
    return this.request<AddressDto[]>("GET", "/api/v1/customers/me/addresses");
  }
  createAddress(body: Record<string, unknown>) {
    return this.request<AddressDto>("POST", "/api/v1/customers/me/addresses", body);
  }
  updateAddress(id: string, body: Record<string, unknown>) {
    return this.request<AddressDto>("PATCH", `/api/v1/customers/me/addresses/${id}`, body);
  }
  deleteAddress(id: string) {
    return this.request<{ success: boolean }>("DELETE", `/api/v1/customers/me/addresses/${id}`);
  }
  generic<T>(method: string, path: string, body?: unknown, query?: Query) {
    return this.request<T>(method, path, body, query);
  }
}

export type { PageMeta };
