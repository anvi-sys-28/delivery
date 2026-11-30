import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, PackagePlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Pagination, Tabs } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";

type Row = Record<string, any>;

export function InventoryPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("stock");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const [warehouseId, setWarehouseId] = useState("");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState({ warehouseId: "", productId: "", quantity: "", note: "" });
  const [adjusting, setAdjusting] = useState<Row | null>(null);
  const [adjustQty, setAdjustQty] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const { data: warehouses } = useQuery({ queryKey: ["warehouses"], queryFn: () => api.generic<Row[]>("GET", "/api/v1/warehouses") });
  const { data: products } = useQuery({
    queryKey: ["products", "options"],
    queryFn: () => api.products({ page: 1, pageSize: 100, status: "ACTIVE" }),
  });
  const { data: summary } = useQuery({ queryKey: ["inventory-summary"], queryFn: () => api.generic<Row>("GET", "/api/v1/inventory/summary") });

  const stock = useQuery({
    queryKey: ["inventory", page, debounced, warehouseId],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/inventory", undefined, { page, pageSize: 20, search: debounced, warehouseId }),
    enabled: tab === "stock",
  });

  const movements = useQuery({
    queryKey: ["inventory-movements", page, warehouseId],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/inventory/movements", undefined, { page, pageSize: 20, warehouseId }),
    enabled: tab === "movements",
  });

  const lowStock = useQuery({
    queryKey: ["inventory-low-stock"],
    queryFn: () => api.generic<Row[]>("GET", "/api/v1/inventory/low-stock"),
    enabled: tab === "low",
  });

  const receive = useMutation({
    mutationFn: () =>
      api.generic("POST", "/api/v1/inventory/receipts", {
        warehouseId: receipt.warehouseId,
        productId: receipt.productId,
        quantity: Number(receipt.quantity),
        note: receipt.note || undefined,
      }),
    onSuccess: () => {
      toast({ title: "Stock received" });
      setReceiptOpen(false);
      setReceipt({ warehouseId: "", productId: "", quantity: "", note: "" });
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
      void queryClient.invalidateQueries({ queryKey: ["inventory-summary"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to receive stock"),
  });

  const adjust = useMutation({
    mutationFn: () =>
      api.generic("PATCH", `/api/v1/inventory/${adjusting?.id}/adjust`, { onHandQty: Number(adjustQty), reason: adjustReason }),
    onSuccess: () => {
      toast({ title: "Stock adjusted" });
      setAdjusting(null);
      setAdjustQty("");
      setAdjustReason("");
      void queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
    onError: (err) => toast({ title: "Adjustment failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const stockColumns: Column<Row>[] = [
    {
      key: "product",
      header: "Product",
      render: (row) => (
        <div>
          <p className="text-xs font-medium text-slate-900">{row.productName ?? row.product?.name}</p>
          <p className="text-[11px] text-muted-foreground">{row.sku ?? row.product?.sku} · {row.warehouseName ?? row.warehouse?.name}</p>
        </div>
      ),
    },
    { key: "onHandQty", header: "On hand", render: (row) => <span className="text-xs font-medium">{row.onHandQty}</span> },
    { key: "reservedQty", header: "Reserved", render: (row) => <span className="text-xs">{row.reservedQty}</span> },
    {
      key: "availableQty",
      header: "Available",
      render: (row) => {
        const available = row.availableQty ?? row.onHandQty - row.reservedQty;
        return <Badge tone={available <= (row.reorderLevel ?? 0) ? "danger" : available < 20 ? "warning" : "success"}>{available}</Badge>;
      },
    },
    { key: "reorderLevel", header: "Reorder at", render: (row) => <span className="text-xs">{row.reorderLevel ?? 0}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setAdjusting(row);
            setAdjustQty(String(row.onHandQty));
          }}
        >
          Adjust
        </Button>
      ),
    },
  ];

  const movementColumns: Column<Row>[] = [
    { key: "createdAt", header: "When", render: (row) => <span className="text-xs">{formatDateTime(row.createdAt)}</span> },
    { key: "product", header: "Product", render: (row) => <span className="text-xs">{row.productName ?? row.product?.name ?? "—"}</span> },
    { key: "type", header: "Type", render: (row) => <StatusBadge status={row.type} /> },
    { key: "quantity", header: "Qty", render: (row) => <span className={`text-xs font-medium ${row.quantity < 0 ? "text-red-600" : "text-emerald-600"}`}>{row.quantity}</span> },
    { key: "warehouse", header: "Warehouse", render: (row) => <span className="text-xs">{row.warehouseName ?? row.warehouse?.name ?? "—"}</span> },
    { key: "note", header: "Note", render: (row) => <span className="text-[11px] text-muted-foreground">{row.note ?? row.reason ?? "—"}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Central stock ledger across warehouses, with reservations from live orders."
        actions={
          <Button size="sm" onClick={() => { setError(null); setReceiptOpen(true); }}>
            <PackagePlus className="h-3.5 w-3.5" /> Receive stock
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["SKUs tracked", summary?.skus ?? "—"],
          ["Units on hand", summary?.onHandQty ?? "—"],
          ["Reserved", summary?.reservedQty ?? "—"],
          ["Low stock", summary?.lowStock ?? "—"],
        ].map(([label, value]) => (
          <div key={String(label)} className="surface p-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
          <Tabs
            value={tab}
            onChange={(value) => {
              setTab(value);
              setPage(1);
            }}
            tabs={[
              { value: "stock", label: "Stock" },
              { value: "low", label: "Low stock" },
              { value: "movements", label: "Movements" },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            {tab !== "movements" ? (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product" className="w-56 pl-8" />
              </div>
            ) : null}
            <Select value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)} className="w-auto min-w-[170px]">
              <option value="">All warehouses</option>
              {(warehouses ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {tab === "stock" ? (
          <>
            <DataTable columns={stockColumns} rows={stock.data?.items} loading={stock.isLoading} rowKey={(row) => row.id} emptyTitle="No stock records" />
            {stock.data ? <Pagination page={page} totalPages={stock.data.meta.totalPages} total={stock.data.meta.total} onPage={setPage} /> : null}
          </>
        ) : null}

        {tab === "movements" ? (
          <>
            <DataTable columns={movementColumns} rows={movements.data?.items} loading={movements.isLoading} rowKey={(row) => row.id} emptyTitle="No stock movements" />
            {movements.data ? <Pagination page={page} totalPages={movements.data.meta.totalPages} total={movements.data.meta.total} onPage={setPage} /> : null}
          </>
        ) : null}

        {tab === "low" ? (
          <DataTable
            columns={stockColumns.filter((column) => column.key !== "actions")}
            rows={lowStock.data}
            loading={lowStock.isLoading}
            rowKey={(row) => row.id}
            emptyTitle="Everything is above reorder level"
          />
        ) : null}
      </Card>

      <Dialog
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title="Receive stock"
        description="Creates a RECEIPT movement and increases on-hand quantity atomically."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReceiptOpen(false)}>
              Cancel
            </Button>
            <Button loading={receive.isPending} disabled={!receipt.warehouseId || !receipt.productId || !receipt.quantity} onClick={() => receive.mutate()}>
              Receive
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Warehouse</Label>
            <Select value={receipt.warehouseId} onChange={(event) => setReceipt({ ...receipt, warehouseId: event.target.value })}>
              <option value="">Select warehouse</option>
              {(warehouses ?? []).map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Product</Label>
            <Select value={receipt.productId} onChange={(event) => setReceipt({ ...receipt, productId: event.target.value })}>
              <option value="">Select product</option>
              {(products?.items ?? []).map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · {product.sku}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Quantity</Label>
            <Input type="number" min="1" value={receipt.quantity} onChange={(event) => setReceipt({ ...receipt, quantity: event.target.value })} />
          </div>
          <div>
            <Label>Note</Label>
            <Input value={receipt.note} onChange={(event) => setReceipt({ ...receipt, note: event.target.value })} placeholder="Supplier GRN reference" />
          </div>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>

      <Dialog
        open={!!adjusting}
        onClose={() => setAdjusting(null)}
        title="Adjust stock"
        description={`${adjusting?.productName ?? adjusting?.product?.name ?? "Product"} · ${adjusting?.warehouseName ?? adjusting?.warehouse?.name ?? ""}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdjusting(null)}>
              Cancel
            </Button>
            <Button loading={adjust.isPending} disabled={!adjustReason.trim()} onClick={() => adjust.mutate()}>
              Apply adjustment
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Counted on-hand quantity</Label>
            <Input type="number" min="0" value={adjustQty} onChange={(event) => setAdjustQty(event.target.value)} />
          </div>
          <div>
            <Label>Reason (required for audit)</Label>
            <Input value={adjustReason} onChange={(event) => setAdjustReason(event.target.value)} placeholder="Cycle count variance" />
          </div>
          <p className="text-[11px] text-muted-foreground">Adjustments are written to the stock ledger and audit log; they never bypass reservations.</p>
        </div>
      </Dialog>
    </div>
  );
}
