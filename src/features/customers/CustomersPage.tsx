import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, ShieldBan, ShieldCheck } from "lucide-react";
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
import { formatDate, formatDateTime } from "@/lib/utils";

type Row = Record<string, any>;

export function CustomersPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [accountType, setAccountType] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const debounced = useDebouncedValue(search);

  const { data, isLoading } = useQuery({
    queryKey: ["customers", page, debounced, accountType],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/customers", undefined, { page, pageSize: 20, search: debounced, accountType }),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["customer", selected?.id],
    queryFn: () => api.generic<Row>("GET", `/api/v1/customers/${selected!.id}`),
    enabled: !!selected,
  });

  const setStatus = useMutation({
    mutationFn: (payload: { id: string; status: string }) => api.generic("PATCH", `/api/v1/customers/${payload.id}/status`, { status: payload.status, note: "Changed from admin console" }),
    onSuccess: () => {
      toast({ title: "Customer status updated" });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      setSelected(null);
    },
    onError: (err) => toast({ title: "Update failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "fullName",
      header: "Customer",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName}</p>
          <p className="text-[11px] text-muted-foreground">{row.email ?? row.phone ?? "—"}</p>
        </div>
      ),
    },
    { key: "phone", header: "Phone", render: (row) => <span className="text-xs">{row.phone ?? "—"}</span> },
    { key: "accountType", header: "Type", render: (row) => <StatusBadge status={row.accountType} /> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "orders",
      header: "Orders",
      render: (row) => <span className="text-xs">{row._count?.orders ?? row.ordersCount ?? "—"}</span>,
    },
    { key: "createdAt", header: "Joined", render: (row) => <span className="text-xs text-muted-foreground">{formatDate(row.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Customers" description="Individual and business buyers across B2C and B2B channels." />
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
              placeholder="Search name, email or phone"
              className="pl-9"
            />
          </div>
          <Select
            value={accountType}
            onChange={(event) => {
              setAccountType(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[160px]"
          >
            <option value="">All account types</option>
            {["INDIVIDUAL", "BUSINESS", "FACTORY"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} onRowClick={(row) => setSelected(row)} emptyTitle="No customers found" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.fullName ?? "Customer"}
        description={selected ? `${selected.accountType} · joined ${formatDate(selected.createdAt)}` : undefined}
        width="max-w-xl"
        footer={
          selected ? (
            selected.status === "SUSPENDED" ? (
              <Button size="sm" onClick={() => setStatus.mutate({ id: selected.id, status: "ACTIVE" })}>
                <ShieldCheck className="h-3.5 w-3.5" /> Reactivate
              </Button>
            ) : (
              <Button size="sm" variant="destructive" onClick={() => setStatus.mutate({ id: selected.id, status: "SUSPENDED" })}>
                <ShieldBan className="h-3.5 w-3.5" /> Suspend
              </Button>
            )
          ) : null
        }
      >
        {detailLoading ? <LoadingBlock /> : null}
        {detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md bg-slate-50 p-3">
                <p className="text-[11px] text-muted-foreground">Orders</p>
                <p className="text-lg font-semibold">{detail.totalOrders ?? detail._count?.orders ?? 0}</p>
              </div>
              <div className="rounded-md bg-slate-50 p-3">
                <p className="text-[11px] text-muted-foreground">Lifetime value</p>
                <p className="text-lg font-semibold">₹{Math.round((detail.totalSpentPaise ?? 0) / 100)}</p>
              </div>
            </div>
            <div className="rounded-md border p-3">
              <InfoRow label="Email" value={detail.email ?? "—"} />
              <InfoRow label="Phone" value={detail.phone ?? "—"} />
              <InfoRow label="Status" value={<StatusBadge status={detail.status} />} />
              <InfoRow label="Last login" value={detail.lastLoginAt ? formatDateTime(detail.lastLoginAt) : "Never"} />
            </div>
            {detail.business ? (
              <div className="rounded-md border p-3">
                <p className="mb-1 text-xs font-semibold text-slate-800">Business</p>
                <InfoRow label="Legal name" value={detail.business.legalName} />
                <InfoRow label="GSTIN" value={detail.business.gstin ?? "—"} />
                <InfoRow label="Verification" value={<StatusBadge status={detail.business.verificationStatus} />} />
              </div>
            ) : null}
            {detail.addresses?.length ? (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Addresses</p>
                <div className="space-y-2">
                  {detail.addresses.map((address: Row) => (
                    <div key={address.id} className="rounded-md border px-3 py-2 text-xs">
                      <p className="font-medium text-slate-800">{address.label} {address.isDefault ? "· Default" : ""}</p>
                      <p className="text-muted-foreground">{address.line1}, {address.city} {address.pincode}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
