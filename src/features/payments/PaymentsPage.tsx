import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, RotateCcw, RefreshCw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { InfoRow, Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime, humanize } from "@/lib/utils";

type Row = Record<string, any>;

export function PaymentsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const [refunding, setRefunding] = useState<Row | null>(null);
  const [refund, setRefund] = useState({ amount: "", reason: "" });
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["payments", page, status, method, debounced],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/payments", undefined, { page, pageSize: 20, status, method, search: debounced }),
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      api.generic("POST", "/api/v1/refunds", {
        paymentId: refunding?.id,
        amountPaise: Math.round(Number(refund.amount) * 100),
        reason: refund.reason,
      }),
    onSuccess: () => {
      toast({ title: "Refund initiated" });
      setRefunding(null);
      setRefund({ amount: "", reason: "" });
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Refund failed"),
  });

  const reconcile = useMutation({
    mutationFn: (id: string) => api.generic("POST", `/api/v1/payments/${id}/reconcile`),
    onSuccess: () => {
      toast({ title: "Payment reconciled" });
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
    },
    onError: (err) => toast({ title: "Reconcile failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "paymentNumber",
      header: "Payment",
      render: (row) => (
        <div>
          <p className="font-mono text-[11px] font-semibold text-slate-900">{row.paymentNumber}</p>
          <p className="text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    { key: "customer", header: "Customer", render: (row) => <span className="text-xs">{row.customerName ?? row.customer?.fullName ?? "—"}</span> },
    { key: "method", header: "Method", render: (row) => <span className="text-xs">{humanize(row.method)}</span> },
    { key: "amountPaise", header: "Amount", className: "text-right", headerClassName: "text-right", render: (row) => <span className="font-medium">{formatMoney(row.amountPaise)}</span> },
    { key: "refundedPaise", header: "Refunded", render: (row) => <span className="text-xs">{formatMoney(row.refundedPaise ?? 0)}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-1">
          {row.status !== "REFUNDED" && Number(row.refundedPaise ?? 0) < Number(row.amountPaise) ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setError(null);
                setRefunding(row);
                setRefund({ amount: String((row.amountPaise - (row.refundedPaise ?? 0)) / 100), reason: "" });
              }}
              aria-label="Refund"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          <Button variant="ghost" size="icon" onClick={() => reconcile.mutate(row.id)} aria-label="Reconcile">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Payments" description="Razorpay, COD and credit settlements with reconciliation and refunds." />
      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search payment, customer, provider reference"
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-auto min-w-[150px]">
            <option value="">All statuses</option>
            {["PENDING", "AUTHORIZED", "CAPTURED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
          <Select value={method} onChange={(event) => { setMethod(event.target.value); setPage(1); }} className="w-auto min-w-[140px]">
            <option value="">All methods</option>
            {["RAZORPAY", "COD", "BANK_TRANSFER", "CREDIT_ACCOUNT"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No payments" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!refunding}
        onClose={() => setRefunding(null)}
        title="Issue refund"
        description="Refunds are executed through the payment provider and recorded against the payment."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRefunding(null)}>
              Cancel
            </Button>
            <Button loading={refundMutation.isPending} disabled={!refund.amount || refund.reason.trim().length < 5} onClick={() => refundMutation.mutate()}>
              Refund
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {refunding ? (
            <div className="rounded-md border p-3">
              <InfoRow label="Payment" value={refunding.paymentNumber} />
              <InfoRow label="Captured" value={formatMoney(refunding.amountPaise)} />
              <InfoRow label="Already refunded" value={formatMoney(refunding.refundedPaise ?? 0)} />
              <InfoRow label="Method" value={humanize(refunding.method)} />
            </div>
          ) : null}
          <div>
            <Label>Refund amount (₹)</Label>
            <Input type="number" value={refund.amount} onChange={(event) => setRefund({ ...refund, amount: event.target.value })} />
          </div>
          <div>
            <Label>Reason (audited)</Label>
            <Textarea value={refund.reason} onChange={(event) => setRefund({ ...refund, reason: event.target.value })} placeholder="Damaged goods / customer cancellation" />
          </div>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
