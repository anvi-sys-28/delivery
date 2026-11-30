import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, MapPin } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LoadingBlock } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Warehouse {
  id: string;
  code: string;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  contactName?: string | null;
  contactPhone?: string | null;
  isActive: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

const empty = {
  code: "",
  name: "",
  addressLine: "",
  city: "",
  state: "",
  pincode: "",
  contactName: "",
  contactPhone: "",
  latitude: "",
  longitude: "",
  isActive: true,
};

export function WarehousesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [draft, setDraft] = useState(empty);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["warehouses"], queryFn: () => api.generic<Warehouse[]>("GET", "/api/v1/warehouses") });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDraft(
      editing
        ? {
            code: editing.code,
            name: editing.name,
            addressLine: editing.addressLine,
            city: editing.city,
            state: editing.state,
            pincode: editing.pincode,
            contactName: editing.contactName ?? "",
            contactPhone: editing.contactPhone ?? "",
            latitude: editing.latitude ? String(editing.latitude) : "",
            longitude: editing.longitude ? String(editing.longitude) : "",
            isActive: editing.isActive,
          }
        : empty,
    );
  }, [open, editing]);

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        ...draft,
        contactName: draft.contactName || null,
        contactPhone: draft.contactPhone || null,
        latitude: draft.latitude ? Number(draft.latitude) : null,
        longitude: draft.longitude ? Number(draft.longitude) : null,
      };
      return editing
        ? api.generic<Warehouse>("PATCH", `/api/v1/warehouses/${editing.id}`, payload)
        : api.generic<Warehouse>("POST", "/api/v1/warehouses", payload);
    },
    onSuccess: () => {
      toast({ title: editing ? "Warehouse updated" : "Warehouse created" });
      setOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to save warehouse"),
  });

  return (
    <div>
      <PageHeader
        title="Warehouses"
        description="Stock-holding locations and their dispatch coverage."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> New warehouse
          </Button>
        }
      />
      <Card>
        {isLoading ? <LoadingBlock /> : null}
        {!isLoading && (data ?? []).length === 0 ? <EmptyState title="No warehouses yet" /> : null}
        <div className="divide-y">
          {(data ?? []).map((warehouse) => (
            <div key={warehouse.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{warehouse.name}</p>
                  <Badge tone="neutral">{warehouse.code}</Badge>
                  <Badge tone={warehouse.isActive ? "success" : "neutral"}>{warehouse.isActive ? "Active" : "Inactive"}</Badge>
                </div>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {warehouse.addressLine}, {warehouse.city}, {warehouse.state} {warehouse.pincode}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {warehouse.contactName ?? "No contact"} {warehouse.contactPhone ? `· ${warehouse.contactPhone}` : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setEditing(warehouse);
                  setOpen(true);
                }}
                aria-label="Edit warehouse"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New warehouse"}
        width="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Code</Label>
            <Input value={draft.code} onChange={(event) => setDraft({ ...draft, code: event.target.value })} placeholder="BLR-01" />
          </div>
          <div>
            <Label>Name</Label>
            <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Address</Label>
            <Input value={draft.addressLine} onChange={(event) => setDraft({ ...draft, addressLine: event.target.value })} />
          </div>
          <div>
            <Label>City</Label>
            <Input value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} />
          </div>
          <div>
            <Label>State</Label>
            <Input value={draft.state} onChange={(event) => setDraft({ ...draft, state: event.target.value })} />
          </div>
          <div>
            <Label>Pincode</Label>
            <Input value={draft.pincode} onChange={(event) => setDraft({ ...draft, pincode: event.target.value })} maxLength={6} />
          </div>
          <div>
            <Label>Contact name</Label>
            <Input value={draft.contactName} onChange={(event) => setDraft({ ...draft, contactName: event.target.value })} />
          </div>
          <div>
            <Label>Contact phone</Label>
            <Input value={draft.contactPhone} onChange={(event) => setDraft({ ...draft, contactPhone: event.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Latitude</Label>
              <Input value={draft.latitude} onChange={(event) => setDraft({ ...draft, latitude: event.target.value })} />
            </div>
            <div>
              <Label>Longitude</Label>
              <Input value={draft.longitude} onChange={(event) => setDraft({ ...draft, longitude: event.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })} />
            Active
          </label>
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700 sm:col-span-2">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
