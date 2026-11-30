import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LoadingBlock, Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, humanize } from "@/lib/utils";

type Row = Record<string, any>;

export function SupportPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [internal, setInternal] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["tickets", page, status, priority],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/support", undefined, { page, pageSize: 20, status, priority }),
  });

  const { data: ticket, isLoading: ticketLoading } = useQuery({
    queryKey: ["ticket", selectedId],
    queryFn: () => api.generic<Row>("GET", `/api/v1/support/${selectedId}`),
    enabled: !!selectedId,
  });

  const reply = useMutation({
    mutationFn: () => api.generic("POST", `/api/v1/support/${selectedId}/messages`, { message, isInternal: internal }),
    onSuccess: () => {
      setMessage("");
      void queryClient.invalidateQueries({ queryKey: ["ticket", selectedId] });
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
    },
    onError: (err) => toast({ title: "Reply failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const update = useMutation({
    mutationFn: (payload: Row) => api.generic("PATCH", `/api/v1/support/${selectedId}`, payload),
    onSuccess: () => {
      toast({ title: "Ticket updated" });
      void queryClient.invalidateQueries({ queryKey: ["ticket", selectedId] });
      void queryClient.invalidateQueries({ queryKey: ["tickets"] });
    },
    onError: (err) => toast({ title: "Update failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const rows = (data?.items ?? []).filter((row) =>
    search ? JSON.stringify(row).toLowerCase().includes(search.toLowerCase()) : true,
  );

  const columns: Column<Row>[] = [
    {
      key: "ticketNumber",
      header: "Ticket",
      render: (row) => (
        <div>
          <p className="font-mono text-[11px] font-semibold text-slate-900">{row.ticketNumber}</p>
          <p className="text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "subject",
      header: "Subject",
      render: (row) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{row.subject}</p>
          <p className="text-[11px] text-muted-foreground">{row.user?.fullName ?? "—"} · {humanize(row.category)}</p>
        </div>
      ),
    },
    { key: "priority", header: "Priority", render: (row) => <Badge tone={row.priority === "URGENT" ? "danger" : row.priority === "HIGH" ? "warning" : "neutral"}>{row.priority}</Badge> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "messages",
      header: "Replies",
      render: (row) => <span className="text-xs">{row._count?.messages ?? 0}</span>,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => setSelectedId(row.id)}>
          Open
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Support" description="Customer tickets, internal notes and resolution workflow." />
      <Card>
        <div className="flex flex-wrap gap-2 border-b p-3">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tickets" className="max-w-xs" />
          <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-auto min-w-[150px]">
            <option value="">All statuses</option>
            {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
          <Select value={priority} onChange={(event) => { setPriority(event.target.value); setPage(1); }} className="w-auto min-w-[140px]">
            <option value="">All priorities</option>
            {["LOW", "MEDIUM", "HIGH", "URGENT"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={rows} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No support tickets" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!selectedId}
        onClose={() => setSelectedId(null)}
        title={ticket?.subject ?? "Ticket"}
        description={ticket ? `${ticket.ticketNumber} · ${ticket.user?.fullName ?? ""} · ${ticket.user?.phone ?? ""}` : undefined}
        width="max-w-2xl"
        footer={
          ticket ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">
                {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((value) => (
                  <Button key={value} size="sm" variant={ticket.status === value ? "primary" : "outline"} onClick={() => update.mutate({ status: value })}>
                    {humanize(value)}
                  </Button>
                ))}
              </div>
              <Select className="w-auto" value={ticket.priority} onChange={(event) => update.mutate({ priority: event.target.value })}>
                {["LOW", "MEDIUM", "HIGH", "URGENT"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </Select>
            </div>
          ) : null
        }
      >
        {ticketLoading ? <LoadingBlock /> : null}
        {ticket ? (
          <div className="space-y-3">
            <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-700">
              <p className="font-medium">Original request</p>
              <p className="mt-1 whitespace-pre-wrap">{ticket.description}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{formatDateTime(ticket.createdAt)}</p>
            </div>
            <div className="max-h-72 space-y-2 overflow-y-auto scroll-thin">
              {(ticket.messages ?? []).map((item: Row) => (
                <div key={item.id} className={`rounded-md border p-2.5 text-xs ${item.isInternal ? "border-amber-200 bg-amber-50" : "bg-white"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium text-slate-800">{item.sender?.fullName ?? "User"}{item.isInternal ? " · internal" : ""}</p>
                    <span className="text-[10px] text-slate-400">{formatDateTime(item.createdAt)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{item.message}</p>
                </div>
              ))}
              {(ticket.messages ?? []).length === 0 ? <p className="text-xs text-muted-foreground">No replies yet.</p> : null}
            </div>
            <div>
              <Textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a reply…" />
              <div className="mt-1.5 flex items-center justify-between">
                <label className="flex items-center gap-2 text-[11px] text-slate-600">
                  <input type="checkbox" checked={internal} onChange={(event) => setInternal(event.target.checked)} />
                  Internal note (not visible to customer)
                </label>
                <Button size="sm" loading={reply.isPending} disabled={!message.trim()} onClick={() => reply.mutate()}>
                  <Send className="h-3.5 w-3.5" /> Send
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
