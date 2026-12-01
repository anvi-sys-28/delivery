import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import { ProtectedRoute, RequirePermission } from "@/components/layout/guards";
import { LoginPage } from "@/features/authentication/LoginPage";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { OrdersPage } from "@/features/orders/OrdersPage";
import { OrderDetailPage } from "@/features/orders/OrderDetailPage";
import { BookingsPage } from "@/features/bookings/BookingsPage";
import { BookingDetailPage } from "@/features/bookings/BookingDetailPage";
import { DispatchPage } from "@/features/dispatch/DispatchPage";
import { TrackingPage } from "@/features/tracking/TrackingPage";
import { QuotationsPage } from "@/features/quotations/QuotationsPage";
import { ProductsPage } from "@/features/products/ProductsPage";
import { CategoriesPage } from "@/features/categories/CategoriesPage";
import { InventoryPage } from "@/features/inventory/InventoryPage";
import { WarehousesPage } from "@/features/warehouses/WarehousesPage";
import { PromotionsPage } from "@/features/promotions/PromotionsPage";
import { CustomersPage } from "@/features/customers/CustomersPage";
import { BusinessesPage } from "@/features/businesses/BusinessesPage";
import { PartnersPage } from "@/features/partners/PartnersPage";
import { PartnerApplicationsPage } from "@/features/partners/PartnerApplicationsPage";
import { VehiclesPage } from "@/features/vehicles/VehiclesPage";
import { PaymentsPage } from "@/features/payments/PaymentsPage";
import { PayoutsPage } from "@/features/payouts/PayoutsPage";
import { InvoicesPage } from "@/features/invoices/InvoicesPage";
import { PricingPage } from "@/features/pricing/PricingPage";
import { ReportsPage } from "@/features/reports/ReportsPage";
import { StaffPage } from "@/features/staff/StaffPage";
import { RolesPage } from "@/features/roles/RolesPage";
import { SupportPage } from "@/features/support/SupportPage";
import { NotificationsPage } from "@/features/notifications/NotificationsPage";
import { SettingsPage } from "@/features/settings/SettingsPage";

function guard(permission: string, element: JSX.Element) {
  return <RequirePermission permission={permission}>{element}</RequirePermission>;
}

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", element: guard("dashboard:read", <DashboardPage />) },
      { path: "orders", element: guard("orders:read", <OrdersPage />) },
      { path: "orders/:id", element: guard("orders:read", <OrderDetailPage />) },
      { path: "bookings", element: guard("bookings:read", <BookingsPage />) },
      { path: "bookings/:id", element: guard("bookings:read", <BookingDetailPage />) },
      { path: "dispatch", element: guard("bookings:assign", <DispatchPage />) },
      { path: "tracking", element: guard("tracking:read", <TrackingPage />) },
      { path: "quotations", element: guard("quotations:read", <QuotationsPage />) },
      { path: "products", element: guard("products:read", <ProductsPage />) },
      { path: "categories", element: guard("categories:read", <CategoriesPage />) },
      { path: "inventory", element: guard("inventory:read", <InventoryPage />) },
      { path: "warehouses", element: guard("warehouses:read", <WarehousesPage />) },
      { path: "promotions", element: guard("promotions:read", <PromotionsPage />) },
      { path: "customers", element: guard("customers:read", <CustomersPage />) },
      { path: "businesses", element: guard("businesses:read", <BusinessesPage />) },
      { path: "partners", element: guard("partners:read", <PartnersPage />) },
      { path: "partner-applications", element: guard("partners:verify", <PartnerApplicationsPage />) },
      { path: "partners/verification", element: guard("partners:verify", <PartnerApplicationsPage />) },
      { path: "vehicles", element: guard("vehicles:read", <VehiclesPage />) },
      { path: "payments", element: guard("payments:read", <PaymentsPage />) },
      { path: "payouts", element: guard("payouts:read", <PayoutsPage />) },
      { path: "invoices", element: guard("invoices:read", <InvoicesPage />) },
      { path: "pricing", element: guard("pricing:read", <PricingPage />) },
      { path: "reports", element: guard("reports:read", <ReportsPage />) },
      { path: "staff", element: guard("staff:read", <StaffPage />) },
      { path: "roles", element: guard("roles:read", <RolesPage />) },
      { path: "support", element: guard("support:read", <SupportPage />) },
      { path: "notifications", element: guard("notifications:write", <NotificationsPage />) },
      { path: "settings", element: guard("settings:read", <SettingsPage />) },
      { path: "*", element: <Navigate to="/dashboard" replace /> },
    ],
  },
]);
