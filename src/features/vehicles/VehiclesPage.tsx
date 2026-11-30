import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, CheckCircle2, XCircle } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/utils";

type Row = Record<string, any>;

export function VehiclesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("");
  const debounced = useDebouncedValue(search);

  const { data, isLoading } = useQuery({
    queryKey: ["vehicles", page, debounced, verificationStatus],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/vehicles", undefined, { page, pageSize: 20, search: debounced, verificationStatus }),
  });

  const verify = useMutation({
    mutationFn: (payload: { id: string; action: "APPROVE" | "REJECT" }) => api.generic("POST", `/api/v1/vehicles/${payload.id}/verify`, { action: payload.action }),
    onSuccess: () => {
      toast({ title: "Vehicle verification updated" });
      void queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    },
    onError: (err) => toast({ title: "Action failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const setActive = useMutation({
    mutationFn: (payload: { id: string; isActive: boolean }) => api.generic("POST", `/api/v1/vehicles/${payload.id}/status`, { isActive: payload.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["vehicles"] }),
  });

  const columns: Column<Row>[] = [
    {
      key: "registrationNumber",
      header: "Vehicle",
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900">{row.registrationNumber}</p>
          <p className="text-[11px] text-muted-foreground">
            {row.make ?? ""} {row.model ?? ""} · {row.categoryName ?? row.category?.name ?? "—"}
          </p>
        </div>
      ),
    },
    { key: "partner", header: "Partner", render: (row) => <span className="text-xs">{row.partnerName ?? row.partner?.fullName ?? "—"}</span> },
    { key: "capacityKg", header: "Capacity", render: (row) => <span className="text-xs">{row.capacityKg} kg</span> },
    { key: "verificationStatus", header: "Verification", render: (row) => <StatusBadge status={row.verificationStatus} /> },
    { key: "isActive", header: "Active", render: (row) => <StatusBadge status={row.isActive ? "ACTIVE" : "INACTIVE"} /> },
    { key: "createdAt", header: "Added", render: (row) => <span className="text-xs text-muted-foreground">{formatDate(row.createdAt)}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-1">
          {row.verificationStatus !== "VERIFIED" ? (
            <Button variant="ghost" size="icon" onClick={() => verify.mutate({ id: row.id, action: "APPROVE" })} aria-label="Verify vehicle">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </Button>
          ) : null}
          {row.verificationStatus === "VERIFIED" ? (
            <Button variant="ghost" size="icon" onClick={() => verify.mutate({ id: row.id, action: "REJECT" })} aria-label="Revoke verification">
              <XCircle className="h-4 w-4 text-red-500" />
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={() => setActive.mutate({ id: row.id, isActive: !row.isActive })}>
            {row.isActive ? "Disable" : "Enable"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Vehicles" description="Fleet registered by partners; verification gates dispatch eligibility." />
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
              placeholder="Search registration or partner"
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
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No vehicles" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>
    </div>
  );
}
