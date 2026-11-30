import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Save } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { downloadFromApi } from "@/lib/download";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/misc";
import { DataTable, type Column } from "@/components/tables/data-table";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";

type Config = {
  commissionPercent: number;
  defaultGstPercent: number;
  logisticsGstPercent: number;
  platformFeePaise: number;
  currency: string;
  dispatchOfferTtlSeconds: number;
  locationStaleSeconds: number;
  supportEmail: string;
  freeDeliveryThresholdPaise: number;
};

type AuditRow = Record<string, any>;

export function SettingsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("config");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: () => api.generic<{ config: Config; settings: any[] }>("GET", "/api/v1/settings"),
  });

  const { data: logs, isLoading: logsLoading } = useQuery({
    queryKey: ["audit-logs", page],
    queryFn: () => api.generic<{ items: AuditRow[]; meta: any }>("GET", "/api/v1/settings/audit-logs", undefined, { page, pageSize: 25 }),
    enabled: tab === "audit",
  });

  useEffect(() => {
    if (!data?.config) return;
    setDraft({
      commissionPercent: String(data.config.commissionPercent),
      defaultGstPercent: String(data.config.defaultGstPercent),
      logisticsGstPercent: String(data.config.logisticsGstPercent),
      platformFeePaise: String(data.config.platformFeePaise),
      dispatchOfferTtlSeconds: String(data.config.dispatchOfferTtlSeconds),
      locationStaleSeconds: String(data.config.locationStaleSeconds),
      supportEmail: data.config.supportEmail,
      freeDeliveryThresholdPaise: String(data.config.freeDeliveryThresholdPaise),
    });
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      api.generic("PUT", "/api/v1/settings", {
        commissionPercent: Number(draft.commissionPercent),
        defaultGstPercent: Number(draft.defaultGstPercent),
        logisticsGstPercent: Number(draft.logisticsGstPercent),
        platformFeePaise: Number(draft.platformFeePaise),
        dispatchOfferTtlSeconds: Number(draft.dispatchOfferTtlSeconds),
        locationStaleSeconds: Number(draft.locationStaleSeconds),
        supportEmail: draft.supportEmail,
        freeDeliveryThresholdPaise: Number(draft.freeDeliveryThresholdPaise),
      }),
    onSuccess: () => {
      toast({ title: "Settings saved" });
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to save settings"),
  });

  const columns: Column<AuditRow>[] = [
    { key: "createdAt", header: "When", render: (row) => <span className="text-[11px]">{formatDateTime(row.createdAt)}</span> },
    { key: "action", header: "Action", render: (row) => <span className="font-mono text-[11px]">{row.action}</span> },
    { key: "entityType", header: "Entity", render: (row) => <span className="text-xs">{row.entityType}</span> },
    { key: "entityId", header: "Entity ID", render: (row) => <span className="font-mono text-[10px] text-muted-foreground">{row.entityId?.slice(0, 8) ?? "—"}</span> },
    { key: "user", header: "Actor", render: (row) => <span className="text-xs">{row.user?.email ?? row.userEmail ?? "system"}</span> },
    { key: "ip", header: "IP", render: (row) => <span className="text-[11px] text-muted-foreground">{row.ip ?? "—"}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Platform-wide commerce configuration and the immutable audit trail."
        actions={
          tab === "audit" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  await downloadFromApi("/api/v1/settings/audit-logs/export", "audit-logs.csv");
                } catch {
                  toast({ title: "Export failed", tone: "error" });
                }
              }}
            >
              <Download className="h-3.5 w-3.5" /> Export audit log
            </Button>
          ) : null
        }
      />

      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "config", label: "Configuration" }, { value: "audit", label: "Audit log" }]} />
      </div>

      {tab === "config" ? (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Commerce & logistics</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {([
                ["commissionPercent", "Platform commission (%)"],
                ["defaultGstPercent", "Default GST (%)"],
                ["logisticsGstPercent", "Logistics GST (%)"],
                ["platformFeePaise", "Platform fee (paise)"],
                ["dispatchOfferTtlSeconds", "Offer TTL (seconds)"],
                ["locationStaleSeconds", "GPS stale threshold (seconds)"],
                ["freeDeliveryThresholdPaise", "Free delivery above (paise, 0 = off)"],
                ["supportEmail", "Support email"],
              ] as [string, string][]).map(([key, label]) => (
                <div key={key}>
                  <Label>{label}</Label>
                  <Input value={draft[key] ?? ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
                </div>
              ))}
              {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700 sm:col-span-2">{error}</p> : null}
              <div className="sm:col-span-2">
                <Button loading={save.isPending} onClick={() => save.mutate()}>
                  <Save className="h-3.5 w-3.5" /> Save configuration
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Integration status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {[
                ["Razorpay", "Configured via RAZORPAY_KEY_ID / SECRET on the API"],
                ["S3 uploads", "Configured via S3_* env vars"],
                ["FCM push", "Configured via FCM_* service account"],
                ["Google Maps", "VITE_GOOGLE_MAPS_API_KEY (admin) and GOOGLE_MAPS_API_KEY (API)"],
                ["SMS OTP", "Configured via SMS_PROVIDER_URL / SMS_API_KEY"],
              ].map(([name, detail]) => (
                <div key={name} className="rounded-md border px-3 py-2">
                  <p className="font-medium text-slate-800">{name}</p>
                  <p className="text-[11px] text-muted-foreground">{detail}</p>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                Integrations fail closed with INTEGRATION_NOT_CONFIGURED rather than silently succeeding.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <DataTable columns={columns} rows={logs?.items} loading={logsLoading} rowKey={(row) => row.id} emptyTitle="No audit entries" />
          {logs ? (
            <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
              <span>{logs.meta.total} entries</span>
              <div className="flex gap-1">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Prev
                </Button>
                <Button variant="outline" size="sm" disabled={page >= logs.meta.totalPages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}
