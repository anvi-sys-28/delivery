import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, FileText, CheckCircle2, XCircle, Mail, Phone } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { InfoRow, LoadingBlock, Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";

type Row = Record<string, any>;

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export function PartnerApplicationsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const debounced = useDebouncedValue(search);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["partner-applications", page, debounced, status],
    queryFn: () =>
      api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/partner-applications", undefined, {
        page,
        pageSize: 20,
        search: debounced,
        status,
      }),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["partner-application", selectedId],
    queryFn: () => api.generic<Row>("GET", `/api/v1/partner-applications/${selectedId}`),
    enabled: !!selectedId,
  });

  const review = useMutation({
    mutationFn: (payload: { id: string; status: string; note?: string }) =>
      api.generic("POST", `/api/v1/partner-applications/${payload.id}/status`, { status: payload.status, note: payload.note }),
    onSuccess: () => {
      toast({ title: "Application updated" });
      void queryClient.invalidateQueries({ queryKey: ["partner-applications"] });
      void queryClient.invalidateQueries({ queryKey: ["partner-application", selectedId] });
    },
    onError: (err) => toast({ title: "Action failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "fullName",
      header: "Applicant",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">
            +971 {row.phone ?? "—"} · {row.email ?? "—"}
          </p>
        </div>
      ),
    },
    {
      key: "partnerType",
      header: "Partnering as",
      render: (row) => (
        <div>
          <p className="text-xs text-slate-800">{row.partnerType ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.kitchenName ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "city",
      header: "Location",
      render: (row) => (
        <div>
          <p className="text-xs text-slate-800">{row.city ?? "—"}</p>
          <p className="text-[11px] text-muted-foreground">{row.pincode ?? "—"}</p>
        </div>
      ),
    },
    {
      key: "documents",
      header: "Documents",
      render: (row) => (
        <span className="inline-flex items-center gap-1 text-xs text-slate-700">
          <FileText className="h-3 w-3 text-slate-400" /> {Array.isArray(row.documents) ? row.documents.length : 0}
        </span>
      ),
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "createdAt",
      header: "Submitted",
      render: (row) => <span className="text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</span>,
    },
  ];

  const documents: Row[] = Array.isArray(detail?.documents) ? detail!.documents : [];

  return (
    <div>
      <PageHeader
        title="Partner Applications"
        description="Every application submitted from the RIVO Partner app lands here for review."
      />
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
              placeholder="Search name, phone, email, kitchen or city"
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
            {STATUSES.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={data?.items}
          loading={isLoading}
          rowKey={(row) => row.id}
          onRowClick={(row) => setSelectedId(row.id)}
          emptyTitle="No applications yet"
        />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!selectedId}
        onClose={() => setSelectedId(null)}
        title={detail?.fullName ?? "Application"}
        description={detail ? `${detail.status} · submitted ${formatDateTime(detail.createdAt)}` : undefined}
        width="max-w-2xl"
        footer={
          detail ? (
            <>
              <Button
                size="sm"
                variant="outline"
                loading={review.isPending}
                onClick={() => review.mutate({ id: detail.id, status: "APPROVED" })}
              >
                Approve application
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={review.isPending}
                onClick={() => review.mutate({ id: detail.id, status: "REJECTED", note: "Documents incomplete" })}
              >
                Reject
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
                <InfoRow label="Phone" value={`+971 ${detail.phone ?? "—"}`} />
                <InfoRow label="Email" value={detail.email ?? "—"} />
                <InfoRow label="Date of birth" value={detail.dateOfBirth ?? "—"} />
                <InfoRow label="Gender" value={detail.gender ?? "—"} />
                <InfoRow label="Status" value={<StatusBadge status={detail.status} />} />
              </div>
              <div className="rounded-md border p-3">
                <InfoRow label="Partnering as" value={detail.partnerType ?? "—"} />
                <InfoRow label="Kitchen / store" value={detail.kitchenName ?? "—"} />
                <InfoRow label="City" value={detail.city ?? "—"} />
                <InfoRow label="Pincode" value={detail.pincode ?? "—"} />
                <InfoRow label="Experience" value={detail.experienceYears ? `${detail.experienceYears} years` : "—"} />
              </div>
            </div>

            <div className="rounded-md border p-3">
              <InfoRow label="Address" value={detail.address ?? "—"} />
              <InfoRow label="FSSAI" value={detail.fssaiNumber ?? "—"} />
              <InfoRow label="GSTIN" value={detail.gstin ?? "—"} />
              <InfoRow label="About" value={detail.about ?? "—"} />
              {detail.reviewNote ? <InfoRow label="Review note" value={detail.reviewNote} /> : null}
            </div>

            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                <FileText className="h-3 w-3" /> Documents
              </p>
              {documents.length === 0 ? <p className="text-xs text-muted-foreground">No documents attached.</p> : null}
              <div className="space-y-2">
                {documents.map((document: Row, index: number) => (
                  <div key={`${document.key}-${index}`} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2">
                    <div>
                      <p className="text-xs font-medium text-slate-800">{document.key?.replaceAll(/([A-Z])/g, " $1") ?? "Document"}</p>
                      <p className="text-[10px] text-muted-foreground">{document.name ?? "—"}</p>
                    </div>
                    <span className="text-[10px] text-muted-foreground">Attached</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 border-t pt-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3" /> {detail.email ?? "—"}
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3 w-3" /> +971 {detail.phone ?? "—"}
              </span>
              {detail.status === "APPROVED" ? (
                <span className="inline-flex items-center gap-1 text-emerald-600">
                  <CheckCircle2 className="h-3 w-3" /> Approved
                </span>
              ) : null}
              {detail.status === "REJECTED" ? (
                <span className="inline-flex items-center gap-1 text-red-600">
                  <XCircle className="h-3 w-3" /> Rejected
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
