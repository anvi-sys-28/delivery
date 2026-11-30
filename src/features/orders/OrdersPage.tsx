import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Search, Filter } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select, Textarea, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime } from "@/lib/utils";
import type { OrderDto } from "@flp/shared-types";

const NEXT: Record<string, string[]> = {
  PENDING_PAYMENT: ["CANCELLED"],
  PLACED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKED", "CANCELLED"],
  PACKED: ["READY_FOR_DISPATCH"],
  READY_FOR_DISPATCH: ["DISPATCHED"],
  DISPATCHED: ["OUT_FOR_DELIVERY", "DELIVERED"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
};

export function OrdersPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [orderType, setOrderType] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [selected, setSelected] = useState<OrderDto | null>(null);
  const [nextStatus, setNextStatus] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["orders", page, search, status, orderType],
    queryFn: () => api.orders({ page, pageSize: 20, search: debouncedSearch, status, orderType }),
  });

  const { data: detail } = useQuery({
    queryKey: ["order", selected?.id],
    queryFn: () => api.order(selected!.id),
    enabled: !!selected,
  });

  const mutation = useMutation({
    mutationFn: (payload: { id: string; status: string; note?: string }) => api.updateOrderStatus(payload.id, payload.status, payload.note),
    onSuccess: () => {
      toast({ title: "Order updated" });
      setNextStatus(null);
      setNote("");
      setSelected(null);
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (error) => toast({ title: "Update failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" }),
  });

  const columns: Column<OrderDto & Record<string, unknown>>[] = [
    {
      key: "orderNumber",
      header: "Order",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.orderNumber}</p>
          <p className="text-[11px] text-muted-foreground">{formatDateTime(row.placedAt)}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (row) => (
        <div>
          <p className="text-xs text-slate-800">{row.customerName ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.businessName ?? "Individual"}</p>
        </div>
      ),
    },
    { key: "orderType", header: "Type", render: (row) => <span className="text-xs">{row.orderType}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "paymentStatus", header: "Payment", render: (row) => <StatusBadge status={row.paymentStatus} /> },
    { key: "totalPaise", header: "Total", className: "text-right", headerClassName: "text-right", render: (row) => formatMoney(row.totalPaise) },
  ];

  const order = detail ?? selected;

  return (
    <div>
      <PageHeader title="Orders" description="B2C, B2B, wholesale and scheduled orders across all warehouses." />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search order number or customer"
              className="pl-9"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[160px]"
          >
            <option value="">All statuses</option>
            {["PLACED", "CONFIRMED", "PROCESSING", "PACKED", "READY_FOR_DISPATCH", "DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED", "RETURN_REQUESTED"].map((value) => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
          <Select
            value={orderType}
            onChange={(event) => {
              setOrderType(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[140px]"
          >
            <option value="">All types</option>
            {["B2C", "B2B", "WHOLESALE", "FACTORY"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={data?.items as (OrderDto & Record<string, unknown>)[] | undefined}
          loading={isLoading}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelected(row)}
          emptyTitle="No orders"
          emptyDescription="Orders placed in the customer app appear here in realtime."
        />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!order}
        onClose={() => {
          setSelected(null);
          setNextStatus(null);
        }}
        title={order ? `Order ${order.orderNumber}` : "Order"}
        description={order ? `${order.orderType} · ${formatDateTime(order.placedAt)}` : undefined}
        width="max-w-2xl"
        footer={
          order ? (
            <>
              {(NEXT[order.status] ?? []).map((value) => (
                <Button
                  key={value}
                  size="sm"
                  variant={value === "CANCELLED" ? "outline" : "primary"}
                  onClick={() => setNextStatus(value)}
                >
                  {value === "CANCELLED" ? "Cancel order" : `Mark ${value.replaceAll("_", " ").toLowerCase()}`}
                </Button>
              ))}
              <Button size="sm" variant="secondary" onClick={() => navigate(`/orders/${order.id}`)}>
                Full details
              </Button>
            </>
          ) : null
        }
      >
        {order ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={order.status} />
              <StatusBadge status={order.paymentStatus} />
              <span className="text-xs text-muted-foreground">{order.paymentMethod}</span>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Items</p>
              <div className="divide-y rounded-md border">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-800">{item.productName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.quantity} {item.unit} × {formatMoney(item.unitPricePaise)}
                      </p>
                    </div>
                    <span className="font-medium">{formatMoney(item.lineTotalPaise)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border p-3 text-xs">
                <p className="mb-1 font-semibold text-slate-800">Delivery address</p>
                {order.shippingAddress ? (
                  <>
                    <p>{order.shippingAddress.line1}</p>
                    <p>{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.pincode}</p>
                    <p className="mt-1 text-muted-foreground">{order.shippingAddress.contactName} · {order.shippingAddress.contactPhone}</p>
                  </>
                ) : (
                  <p className="text-muted-foreground">—</p>
                )}
              </div>
              <div className="rounded-md border p-3 text-xs">
                <div className="flex justify-between py-0.5">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>{formatMoney(order.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-muted-foreground">Discount</span>
                  <span>−{formatMoney(order.discountPaise)}</span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-muted-foreground">Tax</span>
                  <span>{formatMoney(order.taxPaise)}</span>
                </div>
                <div className="flex justify-between py-0.5">
                  <span className="text-muted-foreground">Delivery</span>
                  <span>{formatMoney(order.deliveryFeePaise)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t pt-1 font-semibold">
                  <span>Total</span>
                  <span>{formatMoney(order.totalPaise)}</span>
                </div>
              </div>
            </div>

            {order.shipment ? (
              <div className="rounded-md bg-slate-50 p-3 text-xs">
                <p className="font-medium text-slate-800">Shipment {order.shipment.shipmentNumber}</p>
                <p className="text-muted-foreground">
                  {order.shipment.warehouseName ?? "Warehouse"} · {order.shipment.partnerName ?? "No partner yet"}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={!!nextStatus}
        onClose={() => setNextStatus(null)}
        title={`Move order to ${nextStatus?.replaceAll("_", " ").toLowerCase()}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setNextStatus(null)}>
              Cancel
            </Button>
            <Button
              loading={mutation.isPending}
              onClick={() => order && nextStatus && mutation.mutate({ id: order.id, status: nextStatus, note })}
            >
              Confirm
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">The customer is notified instantly and the change is written to the audit log.</p>
          <div>
            <Label>Internal note</Label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note for the audit trail" />
          </div>
        </div>
      </Dialog>

      <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Filter className="h-3.5 w-3.5" /> Filters apply server-side; totals reflect all matching records.
      </div>
    </div>
  );
}
