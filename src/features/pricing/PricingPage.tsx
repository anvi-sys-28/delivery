import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Truck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LoadingBlock } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/utils";

interface VehicleCategory {
  id: string;
  code: string;
  name: string;
  capacityKg: number;
  baseFarePaise: number;
  perKmPaise: number;
  perKgPaise: number;
  minimumFarePaise: number;
  loadingChargePaise: number;
  waitingChargePerHourPaise: number;
  isRefrigerated: boolean;
  isActive: boolean;
}

export function PricingPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<VehicleCategory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["vehicle-categories", "pricing"],
    queryFn: () => api.generic<VehicleCategory[]>("GET", "/api/v1/vehicles/categories", undefined, { includeInactive: true }),
  });

  useEffect(() => {
    if (!editing) return;
    setError(null);
    setDraft({
      baseFareRupees: String(editing.baseFarePaise / 100),
      perKmRupees: String(editing.perKmPaise / 100),
      perKgRupees: String(editing.perKgPaise / 100),
      minimumFareRupees: String(editing.minimumFarePaise / 100),
      loadingRupees: String(editing.loadingChargePaise / 100),
      waitingRupees: String(editing.waitingChargePerHourPaise / 100),
      capacityKg: String(editing.capacityKg),
    });
  }, [editing]);

  const save = useMutation({
    mutationFn: () =>
      api.generic<VehicleCategory>("PATCH", `/api/v1/vehicles/categories/${editing?.id}`, {
        baseFarePaise: Math.round(Number(draft.baseFareRupees || 0) * 100),
        perKmPaise: Math.round(Number(draft.perKmRupees || 0) * 100),
        perKgPaise: Math.round(Number(draft.perKgRupees || 0) * 100),
        minimumFarePaise: Math.round(Number(draft.minimumFareRupees || 0) * 100),
        loadingChargePaise: Math.round(Number(draft.loadingRupees || 0) * 100),
        waitingChargePerHourPaise: Math.round(Number(draft.waitingRupees || 0) * 100),
        capacityKg: Number(draft.capacityKg || 0),
      }),
    onSuccess: () => {
      toast({ title: "Pricing updated" });
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ["vehicle-categories"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Unable to update pricing"),
  });

  return (
    <div>
      <PageHeader
        title="Logistics pricing"
        description="Fare components used by the centralized pricing engine for every booking estimate."
      />
      <Card>
        {isLoading ? <LoadingBlock /> : null}
        <div className="divide-y">
          {(data ?? []).map((category: VehicleCategory) => (
            <div key={category.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="grid h-9 w-9 place-items-center rounded-md bg-slate-100 text-slate-500">
                  <Truck className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{category.name}</p>
                    <Badge tone="neutral">{category.code}</Badge>
                    {category.isRefrigerated ? <Badge tone="info">Refrigerated</Badge> : null}
                    {!category.isActive ? <Badge tone="danger">Inactive</Badge> : null}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Up to {category.capacityKg} kg · base {formatMoney(category.baseFarePaise)} · {formatMoney(category.perKmPaise)}/km ·{" "}
                    {formatMoney(category.perKgPaise)}/kg · min {formatMoney(category.minimumFarePaise)}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditing(category)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            </div>
          ))}
        </div>
      </Card>
      <p className="mt-3 text-[11px] text-muted-foreground">
        Distances come from the configured Maps adapter. Without a Google Maps key the engine uses a straight-line estimate and
        labels it as such in API responses.
      </p>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `${editing.name} pricing` : "Pricing"}
        description="All amounts in rupees; stored as integer paise."
        width="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button loading={save.isPending} onClick={() => save.mutate()}>
              Save pricing
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ["baseFareRupees", "Base fare (₹)"],
            ["perKmRupees", "Per km (₹)"],
            ["perKgRupees", "Per kg (₹)"],
            ["minimumFareRupees", "Minimum fare (₹)"],
            ["loadingRupees", "Loading charge (₹)"],
            ["waitingRupees", "Waiting / hour (₹)"],
            ["capacityKg", "Capacity (kg)"],
          ] as [string, string][]).map(([key, label]) => (
            <div key={key}>
              <Label>{label}</Label>
              <Input type="number" value={draft[key] ?? ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
            </div>
          ))}
          {error ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700 sm:col-span-2">{error}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
