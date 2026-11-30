import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Send, FileText } from "lucide-react";
import type { TransportQuotationDto } from "@flp/shared-types";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Select, Input, Label, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { InfoRow, Pagination } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime } from "@/lib/utils";

export function QuotationsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<TransportQuotationDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ amount: "", tax: "", validUntil: "", notes: "" });

  const { data, isLoading } = useQuery({
    queryKey: ["quotations", page, status],
    queryFn: () => api.quotations({ page, pageSize: 20, status }),
  });

  const respond = useMutation({
    mutationFn: () =>
      api.respondQuotation(selected!.id, {
        amountPaise: Math.round(Number(form.amount) * 100),
        taxPaise: Math.round(Number(form.tax || 0) * 100),
        validUntil: new Date(`${form.validUntil}T18:00:00.000Z`).toISOString(),
        notes: form.notes || undefined,
      }),
    onSuccess: () => {
      toast({ title: "Quotation sent" });
      setSelected(null);
      void queryClient.invalidateQueries({ queryKey: ["quotations"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to send quotation"),
  });

  const columns: Column<TransportQuotationDto & Record<string, unknown>>[] = [
    {
      key: "quotationNumber",
      header: "Quotation",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.quotationNumber}</p>
          <p className="text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "amountPaise", header: "Amount", className: "text-right", headerClassName: "text-right", render: (row) => formatMoney(row.amountPaise) },
    { key: "taxPaise", header: "GST", render: (row) => <span className="text-xs">{formatMoney(row.taxPaise)}</span> },
    { key: "totalPaise", header: "Total", className: "text-right", headerClassName: "text-right", render: (row) => <span className="font-medium">{formatMoney(row.totalPaise)}</span> },
    { key: "validUntil", header: "Valid until", render: (row) => <span className="text-xs text-muted-foreground">{formatDateTime(row.validUntil)}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) =>
        ["REQUESTED", "SENT"].includes(row.status) ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null);
              setSelected(row);
              setForm({
                amount: String(row.amountPaise / 100 || ""),
                tax: String(row.taxPaise / 100 || ""),
                validUntil: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                notes: "",
              });
            }}
          >
            <Send className="h-3.5 w-3.5" /> Respond
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader title="Quotations" description="Cargo enquiries priced by the operations team before a booking is created." />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-auto min-w-[170px]">
            <option value="">All statuses</option>
            {["REQUESTED", "SENT", "ACCEPTED", "REJECTED", "EXPIRED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items as (TransportQuotationDto & Record<string, unknown>)[] | undefined} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No quotation requests" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={`Respond to ${selected?.quotationNumber ?? ""}`}
        description="The customer sees the total including tax and must accept before a booking is created."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button loading={respond.isPending} disabled={!form.amount || !form.validUntil} onClick={() => respond.mutate()}>
              Send quotation
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-md border p-3">
            <InfoRow label="Current status" value={<StatusBadge status={selected?.status ?? "REQUESTED"} />} />
            <InfoRow label="Requested on" value={selected ? formatDateTime(selected.createdAt) : "—"} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Base amount (₹)</Label>
              <Input type="number" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
            </div>
            <div>
              <Label>GST (₹)</Label>
              <Input type="number" value={form.tax} onChange={(event) => setForm({ ...form, tax: event.target.value })} />
            </div>
          </div>
          <div>
            <Label>Valid until</Label>
            <Input type="date" value={form.validUntil} onChange={(event) => setForm({ ...form, validUntil: event.target.value })} />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Inclusions, detention terms, loading conditions" />
          </div>
          {form.amount ? (
            <p className="rounded-md bg-slate-50 p-2 text-xs text-slate-700">
              <FileText className="mr-1 inline h-3 w-3" /> Total quoted:{" "}
              <span className="font-semibold">{formatMoney(Math.round((Number(form.amount) + Number(form.tax || 0)) * 100))}</span>
            </p>
          ) : null}
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
