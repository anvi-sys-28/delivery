import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, UserPlus, ShieldBan } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";

type Row = Record<string, any>;

export function StaffPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "", roleKeys: [] as string[] });

  const { data, isLoading } = useQuery({
    queryKey: ["staff", page, debounced],
    queryFn: () => api.generic<{ items: Row[]; meta: any }>("GET", "/api/v1/staff", undefined, { page, pageSize: 20, search: debounced }),
  });
  const { data: roles } = useQuery({ queryKey: ["roles"], queryFn: () => api.generic<Row[]>("GET", "/api/v1/roles") });

  const create = useMutation({
    mutationFn: () => api.generic("POST", "/api/v1/staff", { ...form, phone: form.phone || undefined }),
    onSuccess: () => {
      toast({ title: "Staff member created" });
      setOpen(false);
      setForm({ fullName: "", email: "", phone: "", password: "", roleKeys: [] });
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to create staff member"),
  });

  const suspend = useMutation({
    mutationFn: (id: string) => api.generic("PATCH", `/api/v1/staff/${id}`, { status: "SUSPENDED" }),
    onSuccess: () => {
      toast({ title: "Staff member suspended" });
      void queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
    onError: (err) => toast({ title: "Action failed", description: err instanceof ApiError ? err.message : "Try again", tone: "error" }),
  });

  const columns: Column<Row>[] = [
    {
      key: "fullName",
      header: "Staff",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.fullName}</p>
          <p className="text-[11px] text-muted-foreground">{row.email}</p>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Roles",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles ?? []).map((role: Row) => (
            <Badge key={role.key} tone="info">{role.name}</Badge>
          ))}
        </div>
      ),
    },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "lastLoginAt", header: "Last login", render: (row) => <span className="text-[11px] text-muted-foreground">{row.lastLoginAt ? formatDateTime(row.lastLoginAt) : "Never"}</span> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) =>
        row.status !== "SUSPENDED" ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => window.confirm(`Suspend ${row.fullName}?`) && suspend.mutate(row.id)}
            aria-label="Suspend"
          >
            <ShieldBan className="h-4 w-4 text-red-500" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Staff"
        description="Internal users, their roles and last activity. Suspending revokes refresh tokens immediately."
        actions={
          <Button size="sm" onClick={() => { setError(null); setOpen(true); }}>
            <UserPlus className="h-3.5 w-3.5" /> Add staff
          </Button>
        }
      />
      <Card>
        <div className="border-b p-3">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search staff"
              className="pl-9"
            />
          </div>
        </div>
        <DataTable columns={columns} rows={data?.items} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No staff" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add staff member"
        description="Assign least-privilege roles. Only Super Admins can grant Super Admin."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} onClick={() => create.mutate()}>
              Create
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Full name</Label>
            <Input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </div>
          <div>
            <Label>Phone (optional)</Label>
            <Input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="10 digits" />
          </div>
          <div>
            <Label>Temporary password</Label>
            <Input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            <p className="mt-1 text-[11px] text-muted-foreground">Minimum 10 characters with upper, lower and a number.</p>
          </div>
          <div>
            <Label>Roles</Label>
            <div className="space-y-1.5 rounded-md border p-2.5">
              {(roles ?? []).map((role) => (
                <label key={role.id} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.roleKeys.includes(role.key)}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        roleKeys: event.target.checked ? [...form.roleKeys, role.key] : form.roleKeys.filter((key) => key !== role.key),
                      })
                    }
                  />
                  {role.name} {role.isSystem ? <span className="text-[10px] text-slate-400">system</span> : null}
                </label>
              ))}
            </div>
          </div>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
