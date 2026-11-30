import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MapPin, Package, Truck, User, FileText } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Textarea, Select } from "@/components/ui/input";
import { InfoRow, LoadingBlock, Tabs } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime, humanize } from "@/lib/utils";
import type { BookingDto } from "@flp/shared-types";

const NEXT_STATUSES: Record<string, { value: string; label: string }[]> = {
  PENDING_ASSIGNMENT: [{ value: "CANCELLED", label: "Cancel booking" }],
  SEARCHING_PARTNER: [{ value: "CANCELLED", label: "Cancel booking" }],
  ASSIGNED: [{ value: "CANCELLED", label: "Cancel booking" }],
  PARTNER_ACCEPTED: [{ value: "EN_ROUTE_PICKUP", label: "Mark en route to pickup" }, { value: "CANCELLED", label: "Cancel booking" }],
  EN_ROUTE_PICKUP: [{ value: "AT_PICKUP", label: "Mark reached pickup" }],
  AT_PICKUP: [{ value: "LOADED", label: "Confirm cargo loaded" }],
  LOADED: [{ value: "IN_TRANSIT", label: "Start transit" }],
  IN_TRANSIT: [{ value: "NEARING_DESTINATION", label: "Mark nearing destination" }, { value: "DELIVERED", label: "Mark delivered" }],
  NEARING_DESTINATION: [{ value: "DELIVERED", label: "Mark delivered" }],
  DELIVERED: [{ value: "COMPLETED", label: "Complete booking" }],
};

interface PartnerOption {
  id: string;
  name: string;
  phone: string;
  rating: number;
  vehicles: { id: string; registrationNumber: string; categoryId: string; categoryName: string }[];
}

export function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [note, setNote] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [vehicleId, setVehicleId] = useState("");

  const { data: booking, isLoading } = useQuery({
    queryKey: ["booking", id],
    queryFn: () => api.booking(id as string),
    enabled: !!id,
    refetchInterval: 30_000,
  });

  const { data: partners } = useQuery({
    queryKey: ["dispatch-partners", booking?.vehicleCategoryId],
    queryFn: () => api.generic<PartnerOption[]>("GET", "/api/v1/dispatch/partners", undefined, { categoryId: booking?.vehicleCategoryId }),
    enabled: assignOpen && !!booking,
  });

  const statusMutation = useMutation({
    mutationFn: (payload: { status: string; note?: string; otp?: string }) => api.updateBookingStatus(id as string, payload.status, payload.otp),
    onSuccess: () => {
      toast({ title: "Booking updated" });
      setStatusOpen(null);
      setOtp("");
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["booking", id] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (error) => toast({ title: "Update failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" }),
  });

  const assignMutation = useMutation({
    mutationFn: () => api.assignPartner(id as string, { partnerId, vehicleId, note }),
    onSuccess: () => {
      toast({ title: "Partner assigned" });
      setAssignOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["booking", id] });
    },
    onError: (error) => toast({ title: "Assignment failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" }),
  });

  if (isLoading || !booking) {
    return (
      <div>
        <PageHeader title="Booking" />
        <LoadingBlock />
      </div>
    );
  }

  const b: BookingDto = booking;
  const pickup = b.stops.find((s) => s.type === "PICKUP");
  const drop = [...b.stops].reverse().find((s) => s.type === "DROPOFF");
  const actions = NEXT_STATUSES[b.status] ?? [];
  const selectedPartner = partners?.find((p) => p.id === partnerId);

  return (
    <div>
      <div className="mb-3">
        <Link to="/bookings" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to bookings
        </Link>
      </div>
      <PageHeader
        title={b.bookingNumber}
        description={`${humanize(b.bookingType)} · ${b.vehicleCategoryName ?? "Vehicle"} · Created ${formatDateTime(b.createdAt)}`}
        actions={
          <>
            <StatusBadge status={b.status} />
            <Link to={`/tracking?booking=${b.id}`}>
              <Button variant="outline" size="sm">
                <MapPin className="h-3.5 w-3.5" /> Track
              </Button>
            </Link>
            {!b.assignedPartner && ["PENDING_ASSIGNMENT", "SEARCHING_PARTNER", "ASSIGNED"].includes(b.status) ? (
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                Assign partner
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Route & cargo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                {b.stops.map((stop) => (
                  <div key={stop.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`mt-1 h-2.5 w-2.5 rounded-full ${
                          stop.type === "PICKUP" ? "bg-emerald-500" : stop.type === "DROPOFF" ? "bg-red-500" : "bg-slate-400"
                        }`}
                      />
                      {stop.sequence < b.stops.length - 1 ? <span className="mt-1 h-full w-px bg-slate-200" /> : null}
                    </div>
                    <div className="pb-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        {humanize(stop.type)} · {stop.contactName} · {stop.contactPhone}
                      </p>
                      <p className="text-sm text-slate-800">{stop.addressLine}</p>
                      <p className="text-xs text-muted-foreground">
                        {stop.city}, {stop.state} {stop.pincode}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
                <InfoRow label="Cargo" value={`${humanize(b.cargo.cargoCategory)} · ${b.cargo.weightKg} kg`} />
                <InfoRow label="Quantity" value={`${b.cargo.quantity} units`} />
                <InfoRow label="Vehicle count" value={b.vehicleCount} />
                <InfoRow label="Distance" value={`${b.distanceKm} km`} />
                <InfoRow label="Est. duration" value={`${Math.round(b.estimatedDurationMinutes / 60)}h ${b.estimatedDurationMinutes % 60}m`} />
                <InfoRow label="Refrigeration" value={b.cargo.requiresRefrigeration ? "Required" : "Not required"} />
              </div>
              {b.cargo.specialInstructions ? (
                <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{b.cargo.specialInstructions}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Service timeline</CardTitle>
              <span className="text-[11px] text-muted-foreground">Recorded by the backend</span>
            </CardHeader>
            <CardContent>
              <Timeline events={b.timeline ?? []} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Fare breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              <InfoRow label="Base fare" value={formatMoney(b.baseFarePaise)} />
              <InfoRow label="Distance" value={formatMoney(b.distanceFarePaise)} />
              <InfoRow label="Weight" value={formatMoney(b.weightFarePaise)} />
              <InfoRow label="Loading" value={formatMoney(b.loadingChargePaise)} />
              <InfoRow label="Waiting" value={formatMoney(b.waitingChargePaise)} />
              <InfoRow label="Platform fee" value={formatMoney(b.platformFeePaise)} />
              <InfoRow label="GST" value={formatMoney(b.taxPaise)} />
              <div className="mt-2 border-t pt-2">
                <InfoRow label="Total" value={<span className="text-sm font-semibold">{formatMoney(b.totalPaise)}</span>} />
                <InfoRow label="Partner earning" value={formatMoney(b.partnerEarningPaise)} />
                <InfoRow label="Commission" value={formatMoney(b.platformCommissionPaise)} />
                <InfoRow label="Payment" value={`${humanize(b.paymentMethod)}`} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Assignment</CardTitle>
            </CardHeader>
            <CardContent>
              {b.assignedPartner ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
                      <User className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{b.assignedPartner.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {b.assignedPartner.phone} · ★ {b.assignedPartner.rating.toFixed(1)}
                      </p>
                    </div>
                  </div>
                  {b.vehicle ? (
                    <div className="rounded-md border px-3 py-2 text-xs text-slate-700">
                      <Truck className="mr-1.5 inline h-3.5 w-3.5 text-slate-400" />
                      {b.vehicle.registrationNumber} · {b.vehicle.categoryName ?? ""} · {b.vehicle.capacityKg} kg
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No partner assigned yet. Assign manually or let auto-dispatch offer the trip.</p>
              )}
            </CardContent>
          </Card>

          {actions.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Operations</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {actions.map((action) => (
                  <Button
                    key={action.value}
                    variant={action.value === "CANCELLED" ? "outline" : "primary"}
                    size="sm"
                    className="justify-start"
                    onClick={() => setStatusOpen(action.value)}
                  >
                    {action.label}
                  </Button>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <Dialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Assign partner"
        description="Only verified partners with a matching vehicle category are listed."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!partnerId || !vehicleId} loading={assignMutation.isPending} onClick={() => assignMutation.mutate()}>
              Assign
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Partner</Label>
            <Select
              value={partnerId}
              onChange={(event) => {
                setPartnerId(event.target.value);
                setVehicleId("");
              }}
            >
              <option value="">Select a partner</option>
              {(partners ?? []).map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {partner.name} · ★ {partner.rating.toFixed(1)}
                </option>
              ))}
            </Select>
            {partners && partners.length === 0 ? (
              <p className="mt-1 text-xs text-amber-700">No online verified partner matches this vehicle category.</p>
            ) : null}
          </div>
          <div>
            <Label>Vehicle</Label>
            <Select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} disabled={!selectedPartner}>
              <option value="">Select a vehicle</option>
              {(selectedPartner?.vehicles ?? []).map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registrationNumber} · {vehicle.categoryName}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Note (optional)</Label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Dispatch instructions" />
          </div>
        </div>
      </Dialog>

      <Dialog
        open={!!statusOpen}
        onClose={() => setStatusOpen(null)}
        title={`Move booking to ${humanize(statusOpen ?? "")}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStatusOpen(null)}>
              Cancel
            </Button>
            <Button
              loading={statusMutation.isPending}
              onClick={() => statusMutation.mutate({ status: statusOpen as string, note, otp: otp || undefined })}
            >
              Confirm
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            This updates the customer app and admin tracking immediately. Status changes are recorded in the audit log.
          </p>
          {["LOADED", "DELIVERED"].includes(statusOpen ?? "") ? (
            <div>
              <Label>Customer OTP</Label>
              <Input value={otp} onChange={(event) => setOtp(event.target.value)} placeholder="4-digit OTP" maxLength={6} />
            </div>
          ) : null}
          <div>
            <Label>Note (optional)</Label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export function Timeline({ events, expanded = true }: { events: { id: string; title: string; description?: string | null; occurredAt: string; actorName?: string | null }[]; expanded?: boolean }) {
  const [showAll, setShowAll] = useState(false);
  const visible = expanded && !showAll ? events.slice(0, 5) : events;
  if (events.length === 0) return <p className="py-4 text-center text-xs text-muted-foreground">No timeline events yet.</p>;
  return (
    <div>
      <ol className="space-y-0">
        {visible.map((event, index) => (
          <li key={event.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span className={`mt-1.5 h-2 w-2 rounded-full ${index === visible.length - 1 ? "bg-primary" : "bg-slate-300"}`} />
              {index < visible.length - 1 ? <span className="my-1 h-full w-px bg-slate-200" /> : null}
            </div>
            <div className="pb-3">
              <p className="text-xs font-semibold text-slate-900">{event.title}</p>
              <p className="text-[11px] text-slate-500">{formatDateTime(event.occurredAt)}</p>
              {event.description ? <p className="mt-0.5 text-xs text-slate-600">{event.description}</p> : null}
              {event.actorName ? <p className="text-[10px] text-slate-400">by {event.actorName}</p> : null}
            </div>
          </li>
        ))}
      </ol>
      {expanded && events.length > 5 ? (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs font-medium text-primary hover:underline">
          {showAll ? "See less" : `See more (${events.length - 5})`}
        </button>
      ) : null}
    </div>
  );
}

export { Package, FileText, Tabs };
