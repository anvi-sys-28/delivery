import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  BadgeIndianRupee,
  Boxes,
  Building2,
  ClipboardList,
  Truck,
  Users,
  Car,
  ShieldAlert,
  ArrowRight,
  MapPin,
} from "lucide-react";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/charts/stat-card";
import { RevenueChart, OrderTrendChart } from "@/components/charts/revenue-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { formatMoney, formatDateTime, humanize } from "@/lib/utils";
import { LoadingBlock } from "@/components/ui/misc";
import type { BookingDto, OrderDto } from "@flp/shared-types";

export function DashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ["dashboard"], queryFn: () => api.dashboard(), refetchInterval: 60_000 });

  const orderColumns: Column<OrderDto & Record<string, unknown>>[] = [
    { key: "orderNumber", header: "Order", render: (row) => <span className="font-medium text-slate-900">{row.orderNumber}</span> },
    {
      key: "customerName",
      header: "Customer",
      render: (row) => (
        <div>
          <p className="text-slate-800">{row.customerName ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.businessName ?? humanize(row.orderType)}</p>
        </div>
      ),
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "totalPaise", header: "Total", className: "text-right", headerClassName: "text-right", render: (row) => formatMoney(row.totalPaise) },
    { key: "placedAt", header: "Placed", render: (row) => <span className="text-xs text-muted-foreground">{formatDateTime(row.placedAt)}</span> },
  ];

  if (isLoading || !data) {
    return (
      <div>
        <PageHeader title="Operations dashboard" description="Live view of commerce, logistics and partner performance." />
        <LoadingBlock label="Loading dashboard" />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Operations dashboard"
        description="Live view of commerce, logistics and partner performance."
        actions={
          <Link to="/tracking" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90">
            <MapPin className="h-4 w-4" /> Live tracking
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total revenue" value={formatMoney(data.revenuePaise, true)} hint="Captured payments" icon={<BadgeIndianRupee className="h-4 w-4" />} />
        <StatCard label="This month" value={formatMoney(data.monthlyRevenuePaise, true)} hint="Revenue since the 1st" icon={<ClipboardList className="h-4 w-4" />} accent="sky" />
        <StatCard label="Total orders" value={data.totalOrders} hint={`${data.b2cOrders} B2C · ${data.b2bOrders} B2B`} icon={<Boxes className="h-4 w-4" />} accent="violet" />
        <StatCard label="Logistics bookings" value={data.logisticsBookings} hint={`${data.activeDeliveries} active`} icon={<Truck className="h-4 w-4" />} accent="amber" />
        <StatCard label="Customers" value={data.totalCustomers} hint="Registered accounts" icon={<Users className="h-4 w-4" />} />
        <StatCard label="Businesses" value={data.registeredBusinesses} hint={`${data.pendingVerifications} pending verification`} icon={<Building2 className="h-4 w-4" />} accent="sky" />
        <StatCard label="Active drivers" value={data.activeDrivers} hint={`${data.totalVehicles} vehicles`} icon={<Car className="h-4 w-4" />} accent="violet" />
        <StatCard
          label="Delivery performance"
          value={`${data.deliveryPerformancePercent}%`}
          hint="Delivered vs cancelled"
          icon={<ShieldAlert className="h-4 w-4" />}
          accent="amber"
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Revenue trend</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">Captured payments over the last six months</p>
            </div>
          </CardHeader>
          <CardContent>
            <RevenueChart data={data.revenueTrend} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Order mix</CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">B2C vs B2B, last 7 days</p>
            </div>
          </CardHeader>
          <CardContent>
            <OrderTrendChart data={data.orderTrend} />
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Recent orders</CardTitle>
            <Link to="/orders" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <DataTable
            columns={orderColumns}
            rows={data.recentOrders as (OrderDto & Record<string, unknown>)[]}
            rowKey={(row) => row.id}
            emptyTitle="No orders yet"
          />
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Active logistics</CardTitle>
            <Link to="/bookings" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              All bookings <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.activeBookings.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No active shipments.</p>
            ) : (
              data.activeBookings.slice(0, 5).map((booking: BookingDto) => {
                const pickup = booking.stops.find((s) => s.type === "PICKUP");
                const drop = [...booking.stops].reverse().find((s) => s.type === "DROPOFF");
                return (
                  <Link key={booking.id} to={`/tracking?booking=${booking.id}`} className="block rounded-lg border p-3 transition hover:border-primary/40 hover:bg-accent/30">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{booking.bookingNumber}</p>
                      <StatusBadge status={booking.status} />
                    </div>
                    <p className="mt-1.5 truncate text-[11px] text-slate-600">
                      {pickup?.city ?? "—"} → {drop?.city ?? "—"} · {booking.distanceKm} km
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {booking.vehicleCategoryName ?? "Vehicle"} · {booking.assignedPartner?.fullName ?? "Unassigned"}
                    </p>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
