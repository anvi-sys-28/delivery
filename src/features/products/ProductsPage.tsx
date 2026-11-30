import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Archive, ImageIcon } from "lucide-react";
import type { CategoryDto, ProductDto, ProductPriceDto } from "@flp/shared-types";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/misc";
import { DataTable, type Column } from "@/components/tables/data-table";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatMoney, humanize } from "@/lib/utils";

interface Draft {
  name: string;
  sku: string;
  description: string;
  shortDescription: string;
  categoryId: string;
  unit: string;
  brand: string;
  gstPercent: string;
  minOrderQty: string;
  status: string;
  imageUrl: string;
  isPerishable: boolean;
  shelfLifeDays: string;
  prices: Record<string, { rupees: string; minQty: string }>;
}

const emptyDraft = (): Draft => ({
  name: "",
  sku: "",
  description: "",
  shortDescription: "",
  categoryId: "",
  unit: "kg",
  brand: "",
  gstPercent: "5",
  minOrderQty: "1",
  status: "DRAFT",
  imageUrl: "",
  isPerishable: false,
  shelfLifeDays: "",
  prices: {
    RETAIL: { rupees: "", minQty: "1" },
    WHOLESALE: { rupees: "", minQty: "10" },
    BULK: { rupees: "", minQty: "50" },
    FACTORY: { rupees: "", minQty: "100" },
  },
});

function toDraft(product: ProductDto): Draft {
  const draft = emptyDraft();
  draft.name = product.name;
  draft.sku = product.sku;
  draft.description = product.description;
  draft.shortDescription = product.shortDescription ?? "";
  draft.categoryId = product.categoryId;
  draft.unit = product.unit;
  draft.brand = product.brand ?? "";
  draft.gstPercent = String(product.gstPercent);
  draft.minOrderQty = String(product.minOrderQty);
  draft.status = product.status;
  draft.imageUrl = product.images[0]?.url ?? "";
  draft.isPerishable = product.isPerishable;
  draft.shelfLifeDays = product.shelfLifeDays ? String(product.shelfLifeDays) : "";
  for (const price of product.prices) {
    draft.prices[price.tier] = { rupees: String(price.unitPricePaise / 100), minQty: String(price.minQty) };
  }
  return draft;
}

export function ProductsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDto | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [error, setError] = useState<string | null>(null);

  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: () => api.categories({ includeInactive: true }) });
  const { data, isLoading } = useQuery({
    queryKey: ["products", page, debouncedSearch, categoryId, status],
    queryFn: () => api.products({ page, pageSize: 20, search: debouncedSearch, categoryId, status }),
  });

  useEffect(() => {
    if (!open) return;
    setDraft(editing ? toDraft(editing) : emptyDraft());
    setError(null);
  }, [open, editing]);

  const save = useMutation({
    mutationFn: async () => {
      const prices: ProductPriceDto[] = Object.entries(draft.prices)
        .filter(([, value]) => Number(value.rupees) > 0)
        .map(([tier, value]) => ({
          tier: tier as ProductPriceDto["tier"],
          currency: "INR",
          unitPricePaise: Math.round(Number(value.rupees) * 100),
          minQty: Number(value.minQty) || 1,
        }));
      const payload = {
        name: draft.name,
        sku: draft.sku,
        description: draft.description,
        shortDescription: draft.shortDescription || null,
        categoryId: draft.categoryId,
        unit: draft.unit,
        brand: draft.brand || null,
        gstPercent: Number(draft.gstPercent),
        minOrderQty: Number(draft.minOrderQty) || 1,
        status: draft.status,
        isPerishable: draft.isPerishable,
        shelfLifeDays: draft.shelfLifeDays ? Number(draft.shelfLifeDays) : null,
        images: draft.imageUrl ? [{ url: draft.imageUrl, alt: draft.name, sortOrder: 0 }] : [],
        prices,
      };
      if (editing) return api.generic<ProductDto>("PATCH", `/api/v1/products/${editing.id}`, payload);
      return api.generic<ProductDto>("POST", "/api/v1/products", payload);
    },
    onSuccess: () => {
      toast({ title: editing ? "Product updated" : "Product created" });
      setOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to save product"),
  });

  const archive = useMutation({
    mutationFn: (id: string) => api.generic("DELETE", `/api/v1/products/${id}`),
    onSuccess: () => {
      toast({ title: "Product archived" });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err) => toast({ title: "Archive failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<ProductDto & Record<string, unknown>>[] = [
    {
      key: "name",
      header: "Product",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md border bg-slate-50">
            {row.images[0]?.url ? (
              <img src={row.images[0].url} alt={row.name} className="h-full w-full object-cover" />
            ) : (
              <ImageIcon className="h-4 w-4 text-slate-300" />
            )}
          </span>
          <div>
            <p className="font-medium text-slate-900">{row.name}</p>
            <p className="text-[11px] text-muted-foreground">
              {row.sku} · {row.category?.name ?? "—"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "pricing",
      header: "Retail / Wholesale",
      render: (row) => {
        const retail = row.prices.find((p) => p.tier === "RETAIL");
        const wholesale = row.prices.find((p) => p.tier === "WHOLESALE");
        return (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{retail ? `${formatMoney(retail.unitPricePaise)}/${row.unit}` : "—"}</p>
            <p className="text-[11px] text-muted-foreground">{wholesale ? `${formatMoney(wholesale.unitPricePaise)} wholesale` : "No wholesale price"}</p>
          </div>
        );
      },
    },
    { key: "stock", header: "Stock", render: (row) => <span className="text-xs">{row.availableQty ?? 0}</span> },
    { key: "gstPercent", header: "GST", render: (row) => <span className="text-xs">{row.gstPercent}%</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setEditing(row);
              setOpen(true);
            }}
            aria-label="Edit product"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (window.confirm(`Archive ${row.name}? It will stop being sold.`)) archive.mutate(row.id);
            }}
            aria-label="Archive product"
          >
            <Archive className="h-3.5 w-3.5 text-slate-400" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Products"
        description="Catalogue, tier pricing and stock visibility across warehouses."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> New product
          </Button>
        }
      />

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
              placeholder="Search name, SKU or brand"
              className="pl-9"
            />
          </div>
          <Select
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[160px]"
          >
            <option value="">All categories</option>
            {(categories ?? []).map((category: CategoryDto) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[140px]"
          >
            <option value="">All statuses</option>
            {["ACTIVE", "DRAFT", "INACTIVE", "ARCHIVED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={data?.items as (ProductDto & Record<string, unknown>)[] | undefined}
          loading={isLoading}
          rowKey={(row) => row.id}
          emptyTitle="No products"
          emptyDescription="Create a product to start selling through the customer app."
        />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New product"}
        description="Wholesale and factory prices are hidden from retail customers by the API."
        width="max-w-3xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              {editing ? "Save changes" : "Create product"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Name</Label>
            <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Basmati Rice Premium" />
          </div>
          <div>
            <Label>SKU</Label>
            <Input value={draft.sku} onChange={(event) => setDraft({ ...draft, sku: event.target.value })} placeholder="GRN-RICE-001" />
          </div>
          <div>
            <Label>Category</Label>
            <Select value={draft.categoryId} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value })}>
              <option value="">Select category</option>
              {(categories ?? []).map((category: CategoryDto) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Unit</Label>
            <Select value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })}>
              {["kg", "g", "litre", "ml", "piece", "packet", "bag", "carton", "dozen", "tonne"].map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Pack size</Label>
            <Input value={draft.brand} onChange={(event) => setDraft({ ...draft, brand: event.target.value })} placeholder="Brand (optional)" />
          </div>
          <div>
            <Label>GST %</Label>
            <Input type="number" value={draft.gstPercent} onChange={(event) => setDraft({ ...draft, gstPercent: event.target.value })} />
          </div>
          <div>
            <Label>Minimum order quantity</Label>
            <Input type="number" value={draft.minOrderQty} onChange={(event) => setDraft({ ...draft, minOrderQty: event.target.value })} />
          </div>
          <div>
            <Label>Status</Label>
            <Select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
              {["DRAFT", "ACTIVE", "INACTIVE"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Image URL</Label>
            <Input value={draft.imageUrl} onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} placeholder="https://…" />
          </div>
          <div className="sm:col-span-2">
            <Label>Description</Label>
            <Textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </div>

          <div className="sm:col-span-2">
            <p className="field-label">Price tiers (₹ per unit, min quantity)</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["RETAIL", "WHOLESALE", "BULK", "FACTORY"] as const).map((tier) => (
                <div key={tier} className="rounded-md border p-2.5">
                  <p className="mb-1.5 text-[11px] font-semibold text-slate-700">{humanize(tier)}</p>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="₹ price"
                      value={draft.prices[tier]!.rupees}
                      onChange={(event) =>
                        setDraft({ ...draft, prices: { ...draft.prices, [tier]: { ...draft.prices[tier]!, rupees: event.target.value } } })
                      }
                    />
                    <Input
                      type="number"
                      min="1"
                      placeholder="Min qty"
                      value={draft.prices[tier]!.minQty}
                      onChange={(event) =>
                        setDraft({ ...draft, prices: { ...draft.prices, [tier]: { ...draft.prices[tier]!, minQty: event.target.value } } })
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">At least a retail price is required. Leave other tiers blank to fall back automatically.</p>
          </div>

          <div className="flex items-center gap-4 sm:col-span-2">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draft.isPerishable}
                onChange={(event) => setDraft({ ...draft, isPerishable: event.target.checked })}
              />
              Perishable
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600">Shelf life (days)</span>
              <Input
                type="number"
                className="w-24"
                value={draft.shelfLifeDays}
                onChange={(event) => setDraft({ ...draft, shelfLifeDays: event.target.value })}
              />
            </div>
          </div>

          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700 sm:col-span-2">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
