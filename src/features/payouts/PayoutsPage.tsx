import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { InfoRow, Pagination } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime, humanize } from "@/lib/utils";

type Row = Record<string, any>;

export function PayoutsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [action, setAction] = useState("APPROVE");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["payouts", page, status],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/payouts", undefined, { page, pageSize: 20, status }),
  });

  const { data: summary } = useQuery({ queryKey: ["payout-summary"], queryFn: () => api.generic<Row>("GET", "/api/v1/payouts/summary") });

  const decide = useMutation({
    mutationFn: () => api.generic("POST", `/api/v1/payouts/${selected?.id}/decision`, { action, reference: reference || undefined, note: note || undefined }),
    onSuccess: () => {
      toast({ title: "Payout updated" });
      setSelected(null);
      setReference("");
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["payouts"] });
      void queryClient.invalidateQueries({ queryKey: ["payout-summary"] });
    },
    onError: (err) => toast({ title: "Action failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "payoutNumber",
      header: "Payout",
      render: (row) => (
        <div>
          <p className="font-mono text-[11px] font-semibold text-slate-900">{row.payoutNumber ?? row.id.slice(0, 8)}</p>
          <p className="text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    { key: "partner", header: "Partner", render: (row) => <span className="text-xs">{row.partnerName ?? row.partner?.fullName ?? "—"}</span> },
    { key: "amountPaise", header: "Amount", className: "text-right", headerClassName: "text-right", render: (row) => <span className="font-medium">{formatMoney(row.amountPaise)}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "processedAt", header: "Processed", render: (row) => <span className="text-[11px] text-muted-foreground">{row.processedAt ? formatDateTime(row.processedAt) : "—"}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) =>
        ["REQUESTED", "APPROVED", "PROCESSING"].includes(row.status) ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelected(row);
              setAction(row.status === "REQUESTED" ? "APPROVE" : "MARK_PAID");
            }}
          >
            Decide
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader title="Payouts" description="Partner settlement requests, approvals and bank references." />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Pending requests", summary?.requested ?? summary?.pending ?? 0],
          ["Approved", summary?.approved ?? 0],
          ["Paid out", formatMoney(summary?.paidPaise ?? 0, true)],
          ["Total requested", formatMoney(summary?.totalRequestedPaise ?? summary?.requestedPaise ?? 0, true)],
        ].map(([label, value]) => (
          <div key={String(label)} className="surface p-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </div>
      <Card>
        <div className="flex items-center gap-2 border-b p-3">
          <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-auto min-w-[160px]">
            <option value="">All statuses</option>
            {["REQUESTED", "APPROVED", "PROCESSING", "PAID", "REJECTED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No payout requests" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Payout decision"
        description="Approving moves the request forward; MARK_PAID requires the bank reference."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button loading={decide.isPending} disabled={action === "MARK_PAID" && !reference} onClick={() => decide.mutate()}>
              {humanize(action)}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {selected ? (
            <div className="rounded-md border p-3">
              <InfoRow label="Partner" value={selected.partnerName ?? selected.partner?.fullName ?? "—"} />
              <InfoRow label="Amount" value={formatMoney(selected.amountPaise)} />
              <InfoRow label="Status" value={<StatusBadge status={selected.status} />} />
              <InfoRow label="Requested" value={formatDateTime(selected.createdAt)} />
            </div>
          ) : null}
          <div>
            <Label>Action</Label>
            <Select value={action} onChange={(event) => setAction(event.target.value)}>
              {["APPROVE", "REJECT", "MARK_PAID"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Bank / UTR reference</Label>
            <Input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Required when marking paid" />
          </div>
          <div>
            <Label>Note</Label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
