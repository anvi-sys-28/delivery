import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PERMISSIONS } from "@flp/shared-constants";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingBlock } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

type Role = { id: string; key: string; name: string; description?: string | null; isSystem: boolean; userCount: number; permissions: string[] };

const GROUPS = [...new Set(PERMISSIONS.map((permission) => permission.split(":")[0]))];

export function RolesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Role | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState({ key: "", name: "", description: "" });

  const { data, isLoading } = useQuery({ queryKey: ["roles"], queryFn: () => api.generic<Role[]>("GET", "/api/v1/roles") });

  useEffect(() => {
    if (editing) {
      setPermissions(editing.permissions);
      setError(null);
    }
  }, [editing]);

  const save = useMutation({
    mutationFn: () => api.generic("PATCH", `/api/v1/roles/${editing?.id}`, { permissions }),
    onSuccess: () => {
      toast({ title: "Role permissions updated" });
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to update role"),
  });

  const create = useMutation({
    mutationFn: () => api.generic("POST", "/api/v1/roles", { ...draft, permissions: [] }),
    onSuccess: () => {
      toast({ title: "Role created" });
      setCreateOpen(false);
      setDraft({ key: "", name: "", description: "" });
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to create role"),
  });

  return (
    <div>
      <PageHeader
        title="Roles & permissions"
        description="Least-privilege access control. Permissions are rehydrated from the database on every request."
        actions={
          <Button size="sm" onClick={() => { setError(null); setCreateOpen(true); }}>
            New role
          </Button>
        }
      />
      <Card>
        {isLoading ? <LoadingBlock /> : null}
        <div className="divide-y">
          {(data ?? []).map((role) => (
            <div key={role.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{role.name}</p>
                  <Badge tone="neutral">{role.key}</Badge>
                  {role.isSystem ? <Badge tone="info">System</Badge> : null}
                  <span className="text-[11px] text-muted-foreground">{role.userCount} users</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{role.description ?? "No description"}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{role.permissions.length} permissions</p>
              </div>
              <Button variant="outline" size="sm" disabled={role.key === "SUPER_ADMIN"} onClick={() => setEditing(role)}>
                {role.key === "SUPER_ADMIN" ? "Full access" : "Edit permissions"}
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `${editing.name} permissions` : "Permissions"}
        description="Changes take effect on the next request for affected staff."
        width="max-w-2xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save permissions
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {GROUPS.map((group) => (
            <div key={group}>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{group}</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {PERMISSIONS.filter((permission) => permission.startsWith(`${group}:`)).map((permission) => (
                  <label key={permission} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={permissions.includes(permission)}
                      onChange={(event) =>
                        setPermissions((current) =>
                          event.target.checked ? [...current, permission] : current.filter((item) => item !== permission),
                        )
                      }
                    />
                    {permission}
                  </label>
                ))}
              </div>
            </div>
          ))}
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New role"
        description="Create the role first, then grant its permissions."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button loading={create.isPending} onClick={() => create.mutate()}>
              Create role
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Key</Label>
            <Input value={draft.key} onChange={(event) => setDraft({ ...draft, key: event.target.value.toUpperCase() })} placeholder="REGIONAL_MANAGER" />
          </div>
          <div>
            <Label>Name</Label>
            <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </div>
          <div>
            <Label>Description</Label>
            <Input value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
          </div>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
