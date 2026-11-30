import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, CheckCircle2, XCircle, FileText, Star } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select, Label, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { InfoRow, LoadingBlock, Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime } from "@/lib/utils";

type Row = Record<string, any>;

export function PartnersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const debounced = useDebouncedValue(search);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<{ action: string; note: string } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["partners", page, debounced, status],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/partners", undefined, { page, pageSize: 20, search: debounced, status }),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["partner", selectedId],
    queryFn: () => api.generic<Row>("GET", `/api/v1/partners/${selectedId}`),
    enabled: !!selectedId,
  });

  const verify = useMutation({
    mutationFn: (payload: { id: string; action: string; note?: string }) =>
      api.generic("POST", `/api/v1/partners/${payload.id}/verify`, { action: payload.action, note: payload.note }),
    onSuccess: () => {
      toast({ title: "Partner updated" });
      setDecision(null);
      void queryClient.invalidateQueries({ queryKey: ["partners"] });
      void queryClient.invalidateQueries({ queryKey: ["partner", selectedId] });
    },
    onError: (err) => toast({ title: "Action failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const reviewDocument = useMutation({
    mutationFn: (payload: { documentId: string; action: string }) =>
      api.generic("POST", `/api/v1/partners/documents/${payload.documentId}/review`, { action: payload.action }),
    onSuccess: () => {
      toast({ title: "Document reviewed" });
      void queryClient.invalidateQueries({ queryKey: ["partner", selectedId] });
    },
    onError: (err) => toast({ title: "Review failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "fullName",
      header: "Partner",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName ?? row.user?.fullName ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.phone ?? row.user?.phone ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "rating",
      header: "Rating",
      render: (row) => (
        <span className="inline-flex items-center gap-1 text-xs">
          <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {(row.rating ?? 0).toFixed(1)}
        </span>
      ),
    },
    { key: "trips", header: "Trips", render: (row) => <span className="text-xs">{row.completedTrips ?? row.totalTrips ?? 0}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "online",
      header: "Availability",
      render: (row) => <Badge tone={row.isOnline ? "success" : "neutral"}>{row.isOnline ? "Online" : "Offline"}</Badge>,
    },
    { key: "wallet", header: "Wallet", render: (row) => <span className="text-xs">{formatMoney(row.wallet?.balancePaise ?? row.walletBalancePaise ?? 0)}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => setSelectedId(row.id)}>
          Review
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Partners" description="Driver-partner verification, documents and performance." />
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
              placeholder="Search name or phone"
              className="pl-9"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[180px]"
          >
            <option value="">All statuses</option>
            {["REGISTERED", "PENDING_VERIFICATION", "VERIFIED", "REJECTED", "SUSPENDED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No partners" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!selectedId}
        onClose={() => setSelectedId(null)}
        title={detail?.user?.fullName ?? detail?.fullName ?? "Partner"}
        description={detail ? `${detail.status} · ★ ${(detail.rating ?? 0).toFixed(1)} · ${detail.completedTrips ?? 0} completed trips` : undefined}
        width="max-w-2xl"
        footer={
          detail ? (
            <>
              <Button size="sm" variant="outline" loading={verify.isPending} onClick={() => verify.mutate({ id: detail.id, action: "APPROVE" })}>
                Approve partner
              </Button>
              <Button size="sm" variant="ghost" loading={verify.isPending} onClick={() => verify.mutate({ id: detail.id, action: "REQUEST_CHANGES", note: "Please re-upload clearer documents" })}>
                Request changes
              </Button>
            </>
          ) : null
        }
      >
        {detailLoading ? <LoadingBlock /> : null}
        {detail ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border p-3">
                <InfoRow label="Phone" value={detail.user?.phone ?? "—"} />
                <InfoRow label="Email" value={detail.user?.email ?? "—"} />
                <InfoRow label="Status" value={<StatusBadge status={detail.status} />} />
                <InfoRow label="Online" value={detail.isOnline ? "Yes" : "No"} />
              </div>
              <div className="rounded-md border p-3">
                <InfoRow label="Wallet" value={formatMoney(detail.wallet?.balancePaise ?? 0)} />
                <InfoRow label="Lifetime earnings" value={formatMoney(detail.totalEarningsPaise ?? 0)} />
                <InfoRow label="Joined" value={formatDateTime(detail.createdAt)} />
                <InfoRow label="Last location" value={detail.lastLocationAt ? formatDateTime(detail.lastLocationAt) : "Never"} />
              </div>
            </div>

            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <FileText className="h-3 w-3" /> Documents
              </p>
              {(detail.documents ?? []).length === 0 ? <p className="text-xs text-muted-foreground">No documents uploaded.</p> : null}
              <div className="space-y-2">
                {(detail.documents ?? []).map((document: Row) => (
                  <div key={document.id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
                    <div>
                      <p className="text-xs font-medium text-slate-800">{document.type?.replaceAll("_", " ")}</p>
                      <p className="text-[10px] text-muted-foreground">{document.documentNumber ?? "—"}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <StatusBadge status={document.status} />
                      {document.status !== "APPROVED" ? (
                        <>
                          <Button variant="ghost" size="icon" onClick={() => reviewDocument.mutate({ documentId: document.id, action: "APPROVE" })}>
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => reviewDocument.mutate({ documentId: document.id, action: "REJECT" })}>
                            <XCircle className="h-4 w-4 text-red-500" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Vehicles</p>
              {(detail.vehicles ?? []).length === 0 ? <p className="text-xs text-muted-foreground">No vehicles registered.</p> : null}
              <div className="space-y-2">
                {(detail.vehicles ?? []).map((vehicle: Row) => (
                  <div key={vehicle.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                    <div>
                      <p className="font-medium">{vehicle.registrationNumber}</p>
                      <p className="text-muted-foreground">{vehicle.category?.name ?? vehicle.categoryName ?? "—"} · {vehicle.capacityKg} kg</p>
                    </div>
                    <StatusBadge status={vehicle.verificationStatus} />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t pt-3">
              <Button size="sm" variant="outline" onClick={() => verify.mutate({ id: detail.id, action: "REJECT", note: "KYC rejected" })}>
                Reject KYC
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => api.generic("POST", `/api/v1/partners/${detail.id}/suspend`, { suspended: true }).then(() => {
                  toast({ title: "Partner suspended" });
                  setSelectedId(null);
                  void queryClient.invalidateQueries({ queryKey: ["partners"] });
                })}
              >
                Suspend partner
              </Button>
            </div>
            {decision ? <p className="text-xs text-muted-foreground">{decision.note}</p> : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
