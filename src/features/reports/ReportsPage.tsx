import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { downloadFromApi } from "@/lib/download";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Tabs } from "@/components/ui/misc";
import { StatCard } from "@/components/charts/stat-card";
import { RevenueChart } from "@/components/charts/revenue-chart";
import { DataTable, type Column } from "@/components/tables/data-table";
import { LoadingBlock } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney, humanize } from "@/lib/utils";

type Row = Record<string, any>;

const iso = (date: Date) => date.toISOString().slice(0, 10);

export function ReportsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState("revenue");
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 86400000)));
  const [to, setTo] = useState(iso(new Date()));
  const [exporting, setExporting] = useState<string | null>(null);

  const params = { from, to };
  const revenue = useQuery({ queryKey: ["report-revenue", from, to], queryFn: () => api.generic<Row>("GET", "/api/v1/reports/revenue", undefined, params), enabled: tab === "revenue" });
  const orders = useQuery({ queryKey: ["report-orders", from, to], queryFn: () => api.generic<Row>("GET", "/api/v1/reports/orders", undefined, params), enabled: tab === "orders" });
  const logistics = useQuery({ queryKey: ["report-logistics", from, to], queryFn: () => api.generic<Row>("GET", "/api/v1/reports/logistics", undefined, params), enabled: tab === "logistics" });
  const partners = useQuery({ queryKey: ["report-partners", from, to], queryFn: () => api.generic<Row[]>("GET", "/api/v1/reports/partners", undefined, params), enabled: tab === "partners" });
  const inventory = useQuery({ queryKey: ["report-inventory"], queryFn: () => api.generic<Row>("GET", "/api/v1/reports/inventory"), enabled: tab === "inventory" });
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: () => api.dashboard() });

  const exportCsv = async (resource: string) => {
    setExporting(resource);
    try {
      await downloadFromApi(`/api/v1/reports/export/${resource}?from=${from}&to=${to}`, `${resource}-${from}.csv`);
      toast({ title: "Export downloaded" });
    } catch (error) {
      toast({ title: "Export failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" });
    } finally {
      setExporting(null);
    }
  };

  const simpleColumns = (rows: Row[] | undefined): Column<Row>[] => {
    const first = rows?.[0];
    return first
      ? Object.keys(first).map((key) => ({
          key,
          header: humanize(key),
          render: (row: Row) =>
            typeof row[key] === "number" && /paise/i.test(key) ? formatMoney(row[key]) : String(row[key] ?? "—"),
        }))
      : [];
  };

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Operational and financial reporting computed from the live database."
        actions={
          <>
            {["orders", "bookings", "payments", "partners"].map((resource) => (
              <Button key={resource} variant="outline" size="sm" loading={exporting === resource} onClick={() => exportCsv(resource)}>
                <Download className="h-3.5 w-3.5" /> {humanize(resource)}
              </Button>
            ))}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "revenue", label: "Revenue" },
            { value: "orders", label: "Orders" },
            { value: "logistics", label: "Logistics" },
            { value: "partners", label: "Partners" },
            { value: "inventory", label: "Inventory" },
          ]}
        />
        <div className="flex items-end gap-2">
          <div>
            <Label>From</Label>
            <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          </div>
          <div>
            <Label>To</Label>
            <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          </div>
        </div>
      </div>

      {tab === "revenue" ? (
        revenue.isLoading || !revenue.data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Captured" value={formatMoney(revenue.data.capturedPaise, true)} hint={`${revenue.data.capturedCount} payments`} />
              <StatCard label="Refunded" value={formatMoney(revenue.data.refundedPaise, true)} hint={`${revenue.data.refundCount} refunds`} accent="amber" />
              <StatCard label="Net revenue" value={formatMoney(revenue.data.netRevenuePaise, true)} accent="primary" />
              <StatCard label="Payouts" value={formatMoney(revenue.data.payoutsPaise, true)} accent="violet" />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Revenue trend</CardTitle>
                </CardHeader>
                <CardContent>{dashboard.data ? <RevenueChart data={dashboard.data.revenueTrend} /> : <LoadingBlock />}</CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>By payment method</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <DataTable
                    columns={[
                      { key: "method", header: "Method", render: (row) => humanize(String(row.method)) },
                      { key: "count", header: "Payments", render: (row) => String(row.count) },
                      { key: "amountPaise", header: "Amount", render: (row) => formatMoney(Number(row.amountPaise)) },
                    ]}
                    rows={revenue.data.byMethod}
                    emptyTitle="No payments in range"
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        )
      ) : null}

      {tab === "orders" ? (
        orders.isLoading || !orders.data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Orders" value={orders.data.totals.count} />
              <StatCard label="Revenue" value={formatMoney(orders.data.totals.revenuePaise, true)} accent="sky" />
              <StatCard label="Tax" value={formatMoney(orders.data.totals.taxPaise, true)} accent="violet" />
              <StatCard label="Discounts" value={formatMoney(orders.data.totals.discountPaise, true)} accent="amber" />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>By status</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <DataTable
                    columns={[
                      { key: "status", header: "Status", render: (row) => humanize(String(row.status)) },
                      { key: "count", header: "Orders", render: (row) => String(row.count) },
                      { key: "amountPaise", header: "Amount", render: (row) => formatMoney(Number(row.amountPaise)) },
                    ]}
                    rows={orders.data.byStatus}
                    emptyTitle="No orders in range"
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>By channel</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <DataTable
                    columns={[
                      { key: "type", header: "Type", render: (row) => humanize(String(row.type)) },
                      { key: "count", header: "Orders", render: (row) => String(row.count) },
                      { key: "amountPaise", header: "Amount", render: (row) => formatMoney(Number(row.amountPaise)) },
                    ]}
                    rows={orders.data.byType}
                    emptyTitle="No orders in range"
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        )
      ) : null}

      {tab === "logistics" ? (
        logistics.isLoading || !logistics.data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Bookings" value={logistics.data.totals.count} />
              <StatCard label="Revenue" value={formatMoney(logistics.data.totals.revenuePaise, true)} accent="sky" />
              <StatCard label="Distance" value={`${logistics.data.totals.distanceKm} km`} accent="violet" />
              <StatCard label="Avg trip" value={`${logistics.data.averageTripKm} km`} accent="amber" />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>By status</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <DataTable
                    columns={[
                      { key: "status", header: "Status", render: (row) => humanize(String(row.status)) },
                      { key: "count", header: "Bookings", render: (row) => String(row.count) },
                      { key: "amountPaise", header: "Amount", render: (row) => formatMoney(Number(row.amountPaise)) },
                    ]}
                    rows={logistics.data.byStatus}
                    emptyTitle="No bookings in range"
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Top routes</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <DataTable
                    columns={[
                      { key: "route", header: "Route" },
                      { key: "count", header: "Trips" },
                    ]}
                    rows={logistics.data.topRoutes}
                    emptyTitle="No routes yet"
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        )
      ) : null}

      {tab === "partners" ? (
        <Card>
          <CardHeader><CardTitle>Partner performance</CardTitle></CardHeader>
          <DataTable
            columns={[
              { key: "name", header: "Partner" },
              { key: "status", header: "Status" },
              { key: "rating", header: "Rating", render: (row) => `★ ${(row.rating ?? 0).toFixed(1)}` },
              { key: "trips", header: "Trips" },
              { key: "earningsPaise", header: "Earnings", render: (row) => formatMoney(row.earningsPaise) },
              { key: "commissionPaise", header: "Commission", render: (row) => formatMoney(row.commissionPaise) },
            ]}
            rows={partners.data}
            loading={partners.isLoading}
            emptyTitle="No partners"
          />
        </Card>
      ) : null}

      {tab === "inventory" ? (
        inventory.isLoading || !inventory.data ? (
          <LoadingBlock />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="SKUs" value={inventory.data.skus} />
              <StatCard label="On hand" value={inventory.data.onHandQty} accent="sky" />
              <StatCard label="Reserved" value={inventory.data.reservedQty} accent="violet" />
              <StatCard label="Low stock" value={inventory.data.lowStock} accent="amber" />
            </div>
            <Card>
              <CardHeader><CardTitle>Stock by SKU</CardTitle></CardHeader>
              <CardContent className="p-0">
                <DataTable columns={simpleColumns(inventory.data.rows)} rows={inventory.data.rows} emptyTitle="No inventory records" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Expiring within 30 days</CardTitle></CardHeader>
              <CardContent className="p-0">
                <DataTable
                  columns={[
                    { key: "batchNumber", header: "Batch" },
                    { key: "quantity", header: "Qty" },
                    { key: "expiresAt", header: "Expires", render: (row) => (row.expiresAt ? new Date(String(row.expiresAt)).toLocaleDateString("en-IN") : "—") },
                  ]}
                  rows={inventory.data.expiringBatches}
                  emptyTitle="No batches expiring soon"
                />
              </CardContent>
            </Card>
          </div>
        )
      ) : null}
    </div>
  );
}
