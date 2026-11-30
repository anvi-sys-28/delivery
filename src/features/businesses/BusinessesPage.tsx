import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, CheckCircle2, XCircle } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select, Label, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { InfoRow, Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatMoney } from "@/lib/utils";

type Row = Record<string, any>;

export function BusinessesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("");
  const debounced = useDebouncedValue(search);
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<"APPROVE" | "REJECT" | null>(null);
  const [note, setNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["businesses", page, debounced, verificationStatus],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/businesses", undefined, { page, pageSize: 20, search: debounced, verificationStatus }),
  });

  const verify = useMutation({
    mutationFn: (businessId: string) =>
      api.generic("POST", `/api/v1/businesses/${businessId}/verify`, { action, note: note || undefined }),
    onSuccess: () => {
      toast({ title: "Verification recorded" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["businesses"] });
    },
    onError: (err) => toast({ title: "Verification failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "legalName",
      header: "Business",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.legalName}</p>
          <p className="text-[11px] text-muted-foreground">{row.tradeName ?? row.businessType ?? "—"}</p>
        </div>
      ),
    },
    { key: "gstin", header: "GSTIN", render: (row) => <span className="font-mono text-[11px]">{row.gstin ?? "—"}</span> },
    { key: "accountType", header: "Type", render: (row) => <Badge tone="info">{row.accountType ?? row.user?.accountType ?? "BUSINESS"}</Badge> },
    { key: "verificationStatus", header: "Verification", render: (row) => <StatusBadge status={row.verificationStatus} /> },
    {
      key: "credit",
      header: "Credit limit",
      render: (row) => <span className="text-xs">{row.creditLimitPaise ? formatMoney(row.creditLimitPaise) : "—"}</span>,
    },
    { key: "createdAt", header: "Onboarded", render: (row) => <span className="text-xs text-muted-foreground">{formatDate(row.createdAt)}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={(event) => {
              event.stopPropagation();
              setNote("");
              setAction("APPROVE");
              setOpen(true);
            }}
            aria-label="Approve verification"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={(event) => {
              event.stopPropagation();
              setNote("");
              setAction("REJECT");
              setOpen(true);
            }}
            aria-label="Reject verification"
          >
            <XCircle className="h-4 w-4 text-red-500" />
          </Button>
        </div>
      ),
    },
  ];

  const active = (data?.items ?? []).find((row) => row.id === (verify.variables as string));

  return (
    <div>
      <PageHeader title="Businesses" description="Business and factory accounts, GST verification and credit limits." />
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
              placeholder="Search legal name, GSTIN, contact"
              className="pl-9"
            />
          </div>
          <Select
            value={verificationStatus}
            onChange={(event) => {
              setVerificationStatus(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[170px]"
          >
            <option value="">All verification states</option>
            {["PENDING", "UNDER_REVIEW", "VERIFIED", "REJECTED"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No businesses" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={action === "APPROVE" ? "Approve business verification" : "Reject business verification"}
        description="Decisions are audited and notify the business owner."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={action === "REJECT" ? "destructive" : "primary"}
              loading={verify.isPending}
              onClick={() => active && verify.mutate(active.id)}
            >
              {action === "APPROVE" ? "Approve" : "Reject"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {active ? (
            <div className="rounded-md border p-3">
              <InfoRow label="Business" value={active.legalName} />
              <InfoRow label="GSTIN" value={active.gstin ?? "—"} />
              <InfoRow label="Status" value={<StatusBadge status={active.verificationStatus} />} />
            </div>
          ) : null}
          <div>
            <Label>Note</Label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Reason or internal comment" />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
