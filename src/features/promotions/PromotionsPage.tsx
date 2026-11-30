import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Pagination } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDate } from "@/lib/utils";

interface Coupon {
  id: string;
  code: string;
  description?: string | null;
  discountType: "PERCENT" | "FLAT";
  discountValue: number;
  maxDiscountPaise?: number | null;
  minOrderPaise: number;
  usageLimit?: number | null;
  usedCount: number;
  perUserLimit: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  appliesTo: string;
}

export function PromotionsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    code: "",
    description: "",
    discountType: "PERCENT",
    discountValue: "",
    maxDiscountRupees: "",
    minOrderRupees: "0",
    usageLimit: "",
    perUserLimit: "1",
    startsAt: new Date().toISOString().slice(0, 10),
    endsAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    isActive: true,
    appliesTo: "ALL",
  });

  const { data, isLoading } = useQuery({
    queryKey: ["coupons", page],
    queryFn: () => api.generic<{ items: Coupon[]; meta: { total: number; totalPages: number } }>("GET", "/api/v1/promotions", undefined, { page, pageSize: 20 }),
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDraft(
      editing
        ? {
            code: editing.code,
            description: editing.description ?? "",
            discountType: editing.discountType,
            discountValue: String(editing.discountValue),
            maxDiscountRupees: editing.maxDiscountPaise ? String(editing.maxDiscountPaise / 100) : "",
            minOrderRupees: String(editing.minOrderPaise / 100),
            usageLimit: editing.usageLimit ? String(editing.usageLimit) : "",
            perUserLimit: String(editing.perUserLimit),
            startsAt: editing.startsAt.slice(0, 10),
            endsAt: editing.endsAt.slice(0, 10),
            isActive: editing.isActive,
            appliesTo: editing.appliesTo,
          }
        : {
            code: "",
            description: "",
            discountType: "PERCENT",
            discountValue: "",
            maxDiscountRupees: "",
            minOrderRupees: "0",
            usageLimit: "",
            perUserLimit: "1",
            startsAt: new Date().toISOString().slice(0, 10),
            endsAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
            isActive: true,
            appliesTo: "ALL",
          },
    );
  }, [open, editing]);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        code: draft.code,
        description: draft.description || null,
        discountType: draft.discountType,
        discountValue: Number(draft.discountValue) || 0,
        maxDiscountPaise: draft.maxDiscountRupees ? Math.round(Number(draft.maxDiscountRupees) * 100) : null,
        minOrderPaise: Math.round(Number(draft.minOrderRupees || 0) * 100),
        usageLimit: draft.usageLimit ? Number(draft.usageLimit) : null,
        perUserLimit: Number(draft.perUserLimit) || 1,
        startsAt: new Date(`${draft.startsAt}T00:00:00.000Z`).toISOString(),
        endsAt: new Date(`${draft.endsAt}T23:59:59.000Z`).toISOString(),
        isActive: draft.isActive,
        appliesTo: draft.appliesTo,
      };
      return editing
        ? api.generic<Coupon>("PATCH", `/api/v1/promotions/${editing.id}`, payload)
        : api.generic<Coupon>("POST", "/api/v1/promotions", payload);
    },
    onSuccess: () => {
      toast({ title: editing ? "Coupon updated" : "Coupon created" });
      setOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["coupons"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to save coupon"),
  });

  const columns: Column<Coupon & Record<string, unknown>>[] = [
    {
      key: "code",
      header: "Coupon",
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900">{row.code}</p>
          <p className="text-[11px] text-muted-foreground">{row.description ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "discount",
      header: "Discount",
      render: (row) => (
        <span className="text-xs">
          {row.discountType === "PERCENT" ? `${row.discountValue}%` : formatMoney(row.discountValue)}
          {row.maxDiscountPaise ? ` · max ${formatMoney(row.maxDiscountPaise)}` : ""}
        </span>
      ),
    },
    { key: "minOrderPaise", header: "Min order", render: (row) => <span className="text-xs">{formatMoney(row.minOrderPaise)}</span> },
    { key: "appliesTo", header: "Applies to", render: (row) => <Badge tone="info">{row.appliesTo}</Badge> },
    {
      key: "usage",
      header: "Usage",
      render: (row) => (
        <span className="text-xs">
          {row.usedCount}
          {row.usageLimit ? ` / ${row.usageLimit}` : ""}
        </span>
      ),
    },
    { key: "window", header: "Window", render: (row) => <span className="text-[11px] text-muted-foreground">{formatDate(row.startsAt)} → {formatDate(row.endsAt)}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.isActive ? "ACTIVE" : "INACTIVE"} /> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => {
            setEditing(row);
            setOpen(true);
          }}
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Promotions"
        description="Coupons evaluated server-side at cart and checkout. Never trusted from the client."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> New coupon
          </Button>
        }
      />
      <Card>
        <DataTable
          columns={columns}
          rows={data?.items as (Coupon & Record<string, unknown>)[] | undefined}
          loading={isLoading}
          rowKey={(row) => row.id}
          emptyTitle="No coupons"
        />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.code}` : "New coupon"}
        width="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Code</Label>
            <Input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })} placeholder="FESTIVE10" />
          </div>
          <div>
            <Label>Applies to</Label>
            <Select value={draft.appliesTo} onChange={(event) => setDraft({ ...draft, appliesTo: event.target.value })}>
              {["ALL", "B2C", "B2B", "LOGISTICS"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Type</Label>
            <Select value={draft.discountType} onChange={(event) => setDraft({ ...draft, discountType: event.target.value })}>
              <option value="PERCENT">Percentage</option>
              <option value="FLAT">Flat amount (paise)</option>
            </Select>
          </div>
          <div>
            <Label>{draft.discountType === "PERCENT" ? "Percent off" : "Amount off (paise)"}</Label>
            <Input type="number" value={draft.discountValue} onChange={(event) => setDraft({ ...draft, discountValue: event.target.value })} />
          </div>
          <div>
            <Label>Max discount (₹)</Label>
            <Input type="number" value={draft.maxDiscountRupees} onChange={(event) => setDraft({ ...draft, maxDiscountRupees: event.target.value })} />
          </div>
          <div>
            <Label>Minimum order (₹)</Label>
            <Input type="number" value={draft.minOrderRupees} onChange={(event) => setDraft({ ...draft, minOrderRupees: event.target.value })} />
          </div>
          <div>
            <Label>Total usage limit</Label>
            <Input type="number" value={draft.usageLimit} onChange={(event) => setDraft({ ...draft, usageLimit: event.target.value })} placeholder="Unlimited" />
          </div>
          <div>
            <Label>Per-user limit</Label>
            <Input type="number" value={draft.perUserLimit} onChange={(event) => setDraft({ ...draft, perUserLimit: event.target.value })} />
          </div>
          <div>
            <Label>Starts</Label>
            <Input type="date" value={draft.startsAt} onChange={(event) => setDraft({ ...draft, startsAt: event.target.value })} />
          </div>
          <div>
            <Label>Ends</Label>
            <Input type="date" value={draft.endsAt} onChange={(event) => setDraft({ ...draft, endsAt: event.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Description</Label>
            <Input value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
            Active
          </label>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700 sm:col-span-2">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
