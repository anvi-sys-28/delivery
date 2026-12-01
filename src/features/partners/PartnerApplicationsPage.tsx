import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { UserCheck, UserX, Eye, Clock, CheckCircle, XCircle, FileText } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PartnerApplication {
  id: string;
  partnerId?: string;
  createdPartnerId?: string;
  fullName: string;
  email: string;
  phone: string;
  partnerType: string;
  kitchenName?: string;
  city: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  documents: { key: string; name: string }[];
  submittedAt?: string;   // alias used by some API versions
  createdAt?: string;     // actual backend field
  reviewedAt?: string;
  reviewNote?: string;
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
};

const TABS = ["PENDING", "APPROVED", "REJECTED", "ALL"] as const;
type Tab = (typeof TABS)[number];

export function PartnerApplicationsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("PENDING");
  const [selected, setSelected] = useState<PartnerApplication | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["partner-applications", tab],
    queryFn: () =>
      api.generic<{ items: PartnerApplication[]; meta: any }>(
        "GET",
        `/api/v1/partner-applications${tab !== "ALL" ? `?status=${tab}` : ""}`
      ),
    refetchInterval: 30_000,
  });

  const review = useMutation({
    mutationFn: ({ id, action, reviewNote }: { id: string; action: "APPROVE" | "REJECT"; reviewNote?: string }) =>
      api.generic("PATCH", `/api/v1/partner-applications/${id}/review`, { action, reviewNote }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["partner-applications"] });
      void queryClient.invalidateQueries({ queryKey: ["partner-applications", "pending-count"] });
      setSelected(null);
      setNote("");
      setError(null);
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not update application"),
  });

  const apps = data?.items ?? [];
  const pending = apps.filter((a) => a.status === "PENDING").length;

  return (
    <div>
      <PageHeader
        title="Partner Applications"
        description="Review and approve incoming delivery partner applications."
      />

      {/* Tab bar */}
      <div className="mb-5 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
              tab === t
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            {t === "PENDING" && pending > 0 ? (
              <span className="flex items-center gap-1.5">
                PENDING
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-bold text-black">
                  {pending}
                </span>
              </span>
            ) : (
              t
            )}
          </button>
        ))}
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="py-20 text-center text-sm text-muted-foreground">Loading…</div>
      ) : apps.length === 0 ? (
        <div className="rounded-lg border bg-slate-50 py-16 text-center">
          <CheckCircle className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">No {tab.toLowerCase()} applications</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Partner ID</th>
                <th className="px-4 py-3 text-left">Name</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">City</th>
                <th className="px-4 py-3 text-left">Documents</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Submitted</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {apps.map((app) => (
                <tr key={app.id} className="bg-white hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{app.partnerId ? app.partnerId.slice(0, 8).toUpperCase() : app.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{app.fullName}</p>
                    <p className="text-xs text-slate-400">{app.email}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{app.partnerType}</td>
                  <td className="px-4 py-3 text-slate-700">{app.city}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <FileText className="h-3.5 w-3.5 text-slate-400" />
                      <span className="text-slate-600">{app.documents.length}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", STATUS_STYLES[app.status])}>
                      {app.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {new Date(app.submittedAt ?? app.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setSelected(app); setNote(""); setError(null); }}
                    >
                      <Eye className="mr-1 h-3.5 w-3.5" /> Review
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Review drawer/modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <p className="font-semibold text-slate-900">{selected.fullName}</p>
                <p className="text-xs text-slate-400">
                  {selected.createdPartnerId
                    ? `Partner ID: ${selected.createdPartnerId.slice(0, 8).toUpperCase()}`
                    : selected.partnerId
                    ? `Partner ID: ${selected.partnerId.slice(0, 8).toUpperCase()}`
                    : `Ref: ${selected.id.slice(0, 8).toUpperCase()}`}
                  {" "}· {selected.partnerType}
                </p>
              </div>
              <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", STATUS_STYLES[selected.status])}>
                {selected.status}
              </span>
            </div>

            <div className="space-y-3 px-6 py-4 text-sm">
              <Row label="Email" value={selected.email} />
              <Row label="Phone" value={selected.phone} />
              <Row label="City" value={selected.city} />
              {selected.kitchenName && <Row label="Kitchen / store" value={selected.kitchenName} />}
              <Row label="Submitted" value={new Date(selected.submittedAt ?? selected.createdAt).toLocaleString()} />

              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Documents</p>
                <div className="flex flex-wrap gap-2">
                  {selected.documents.map((doc) => (
                    <span key={doc.key} className="rounded-md border bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
                      {doc.name}
                    </span>
                  ))}
                  {selected.documents.length === 0 && <span className="text-xs text-slate-400">None uploaded</span>}
                </div>
              </div>

              {selected.status === "PENDING" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Review note (optional)
                  </label>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Reason for rejection or approval note…"
                    rows={2}
                    className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
              )}

              {selected.reviewNote && (
                <div className="rounded-md border bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span className="font-semibold">Review note: </span>{selected.reviewNote}
                </div>
              )}

              {error && <p className="text-xs text-red-600">{error}</p>}
            </div>

            <div className="flex justify-end gap-2 border-t px-6 py-4">
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
              {selected.status === "PENDING" && (
                <>
                  <Button
                    variant="outline"
                    className="border-red-200 text-red-600 hover:bg-red-50"
                    loading={review.isPending}
                    onClick={() => review.mutate({ id: selected.id, action: "REJECT", reviewNote: note || undefined })}
                  >
                    <UserX className="mr-1 h-4 w-4" /> Reject
                  </Button>
                  <Button
                    loading={review.isPending}
                    onClick={() => review.mutate({ id: selected.id, action: "APPROVE", reviewNote: note || undefined })}
                  >
                    <UserCheck className="mr-1 h-4 w-4" /> Approve
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="w-28 shrink-0 text-xs font-medium text-slate-400">{label}</span>
      <span className="text-slate-800">{value}</span>
    </div>
  );
}
