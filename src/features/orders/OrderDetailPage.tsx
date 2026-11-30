import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { InfoRow, LoadingBlock } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { Timeline } from "@/features/bookings/BookingDetailPage";
import { formatMoney, formatDateTime, humanize, downloadBlob } from "@/lib/utils";
import { useState } from "react";

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [downloading, setDownloading] = useState(false);

  const { data: order, isLoading } = useQuery({
    queryKey: ["order-detail", id],
    queryFn: () => api.order(id as string),
    enabled: !!id,
  });

  const { data: invoice } = useQuery({
    queryKey: ["order-invoice", id],
    queryFn: () => api.invoices({ page: 1, pageSize: 1, type: "ORDER" }),
    enabled: false,
  });
  void invoice;

  const downloadInvoice = async () => {
    if (!order) return;
    setDownloading(true);
    try {
      const response = await fetch(
        `${(import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:4000"}/api/v1/invoices/${id}/pdf`,
        { headers: { Authorization: `Bearer ${JSON.parse(localStorage.getItem("flp-admin-session") ?? "{}")?.state?.accessToken ?? ""}` } },
      );
      if (!response.ok) throw new Error("Invoice not available yet");
      downloadBlob(await response.blob(), `${order.orderNumber}.pdf`);
    } catch {
      window.alert("The invoice is generated once the order is confirmed. Please refresh and try again.");
    } finally {
      setDownloading(false);
    }
  };

  if (isLoading || !order) {
    return (
      <div>
        <PageHeader title="Order" />
        <LoadingBlock />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3">
        <Link to="/orders" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to orders
        </Link>
      </div>
      <PageHeader
        title={order.orderNumber}
        description={`${humanize(order.orderType)} · placed ${formatDateTime(order.placedAt)}`}
        actions={
          <>
            <StatusBadge status={order.status} />
            <Button variant="outline" size="sm" loading={downloading} onClick={downloadInvoice}>
              <Download className="h-3.5 w-3.5" /> Invoice PDF
            </Button>
            {order.shipment?.bookingId ? (
              <Link to={`/tracking?booking=${order.shipment.bookingId}`}>
                <Button size="sm">
                  <MapPin className="h-3.5 w-3.5" /> Track delivery
                </Button>
              </Link>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <div>
                      <p className="font-medium text-slate-900">{item.productName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.sku} · {item.quantity} {item.unit} × {formatMoney(item.unitPricePaise)} · GST {item.taxPercent}%
                      </p>
                    </div>
                    <span className="font-medium">{formatMoney(item.lineTotalPaise)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <Timeline events={order.timeline ?? []} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow label="Customer" value={order.customerName ?? "—"} />
              <InfoRow label="Business" value={order.businessName ?? "—"} />
              <InfoRow label="Payment" value={humanize(order.paymentMethod)} />
              <InfoRow label="Payment status" value={<StatusBadge status={order.paymentStatus} />} />
              <div className="mt-2 border-t pt-2">
                <InfoRow label="Subtotal" value={formatMoney(order.subtotalPaise)} />
                <InfoRow label="Discount" value={`−${formatMoney(order.discountPaise)}`} />
                <InfoRow label="Tax" value={formatMoney(order.taxPaise)} />
                <InfoRow label="Delivery" value={formatMoney(order.deliveryFeePaise)} />
                <InfoRow label="Total" value={<span className="font-semibold">{formatMoney(order.totalPaise)}</span>} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Shipping address</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-slate-700">
              {order.shippingAddress ? (
                <>
                  <p className="font-medium">{order.shippingAddress.contactName}</p>
                  <p>{order.shippingAddress.line1}</p>
                  <p>
                    {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}
                  </p>
                  <p className="mt-1 text-muted-foreground">{order.shippingAddress.contactPhone}</p>
                </>
              ) : (
                <p className="text-muted-foreground">No address snapshot</p>
              )}
              {order.shipment ? (
                <div className="mt-3 rounded-md bg-slate-50 p-2">
                  <p className="font-medium text-slate-800">{order.shipment.shipmentNumber}</p>
                  <p className="text-muted-foreground">
                    {order.shipment.warehouseName ?? "Warehouse"} · {order.shipment.partnerName ?? "No partner"}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
