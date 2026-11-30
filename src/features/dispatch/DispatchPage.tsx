import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Zap, MapPin, Users } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, LoadingBlock, Pagination } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime, timeAgo, humanize } from "@/lib/utils";
import type { BookingDto } from "@flp/shared-types";

interface PartnerOption {
  id: string;
  name: string;
  phone: string | null;
  rating: number;
  completedTrips: number;
  lastLocationAt: string | null;
  vehicles: { id: string; registrationNumber: string; categoryId: string; categoryName: string; capacityKg: number }[];
}

export function DispatchPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [assignFor, setAssignFor] = useState<BookingDto | null>(null);
  const [partnerId, setPartnerId] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [note, setNote] = useState("");

  const { data: queue, isLoading } = useQuery({
    queryKey: ["dispatch-queue", page],
    queryFn: () => api.generic<{ items: BookingDto[]; meta: { total: number; totalPages: number } }>("GET", "/api/v1/dispatch/queue", undefined, { page, pageSize: 12 }),
    refetchInterval: 20_000,
  });

  const { data: partners } = useQuery({
    queryKey: ["dispatch-available", assignFor?.vehicleCategoryId],
    queryFn: () => api.generic<PartnerOption[]>("GET", "/api/v1/dispatch/partners", undefined, { categoryId: assignFor?.vehicleCategoryId }),
    enabled: !!assignFor,
  });

  const autoAssign = useMutation({
    mutationFn: (bookingId: string) => api.generic<{ offered: boolean }>("POST", `/api/v1/dispatch/auto-assign/${bookingId}`),
    onSuccess: (result) => {
      toast({
        title: result.offered ? "Offer sent" : "No partner available",
        description: result.offered ? "The nearest verified partner has 90 seconds to respond." : "The booking stays queued and retries automatically.",
        tone: result.offered ? "success" : "error",
      });
      void queryClient.invalidateQueries({ queryKey: ["dispatch-queue"] });
    },
    onError: (error) => toast({ title: "Dispatch failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" }),
  });

  const assign = useMutation({
    mutationFn: () => api.assignPartner(assignFor!.id, { partnerId, vehicleId, note }),
    onSuccess: () => {
      toast({ title: "Partner assigned" });
      setAssignFor(null);
      setPartnerId("");
      setVehicleId("");
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["dispatch-queue"] });
    },
    onError: (error) => toast({ title: "Assignment failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" }),
  });

  const selectedPartner = partners?.find((p) => p.id === partnerId);

  return (
    <div>
      <PageHeader
        title="Dispatch board"
        description="Bookings waiting for a partner, with live offers and manual assignment."
        actions={
          <Button variant="outline" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ["dispatch-queue"] })}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-4 xl:grid-cols-4">
        <div className="space-y-3 xl:col-span-3">
          {isLoading ? <LoadingBlock label="Loading dispatch queue" /> : null}
          {!isLoading && (queue?.items.length ?? 0) === 0 ? (
            <Card>
              <EmptyState title="Queue is clear" description="Every booking has a partner assigned. New requests appear here automatically." />
            </Card>
          ) : null}
          {(queue?.items ?? []).map((booking) => {
            const pickup = booking.stops.find((s) => s.type === "PICKUP");
            const drop = [...booking.stops].reverse().find((s) => s.type === "DROPOFF");
            return (
              <Card key={booking.id}>
                <CardContent className="flex flex-wrap items-start justify-between gap-4 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{booking.bookingNumber}</p>
                      <StatusBadge status={booking.status} />
                      <Badge tone="neutral">{booking.vehicleCategoryName ?? "Vehicle"}</Badge>
                      <span className="text-[11px] text-muted-foreground">{timeAgo(booking.createdAt)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-emerald-600" /> {pickup?.city ?? "—"} → {drop?.city ?? "—"}
                      </span>
                      <span>{booking.distanceKm} km</span>
                      <span>{booking.cargo.weightKg} kg</span>
                      <span className="font-medium text-slate-800">{formatMoney(booking.totalPaise)}</span>
                      <span className="text-muted-foreground">Partner earns {formatMoney(booking.partnerEarningPaise)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => navigate(`/bookings/${booking.id}`)}>
                      Details
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={autoAssign.isPending && autoAssign.variables === booking.id}
                      onClick={() => autoAssign.mutate(booking.id)}
                    >
                      <Zap className="h-3.5 w-3.5" /> Auto offer
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setAssignFor(booking);
                        setPartnerId("");
                        setVehicleId("");
                      }}
                    >
                      Assign
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {queue ? <Pagination page={page} totalPages={queue.meta.totalPages} total={queue.meta.total} onPage={setPage} /> : null}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Dispatch rules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-600">
            <p className="flex items-start gap-2">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              Offers go to verified, online partners with a matching vehicle category who are free of active trips.
            </p>
            <p>Nearest partner receives the offer first; the next partner is tried automatically after 90 seconds.</p>
            <p>Manual assignment overrides the queue and immediately notifies both the partner and the customer.</p>
            <p className="rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              Offers expire server-side. Refreshing this board never creates duplicate assignments.
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={!!assignFor}
        onClose={() => setAssignFor(null)}
        title={`Assign ${assignFor?.bookingNumber ?? ""}`}
        description={`${humanize(assignFor?.vehicleCategoryName ?? "")} · ${assignFor?.distanceKm ?? 0} km`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssignFor(null)}>
              Cancel
            </Button>
            <Button disabled={!partnerId || !vehicleId} loading={assign.isPending} onClick={() => assign.mutate()}>
              Assign partner
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <Label>Available partner</Label>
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
                  {partner.name} · ★ {partner.rating.toFixed(1)} · {partner.completedTrips} trips
                </option>
              ))}
            </Select>
            {partners && partners.length === 0 ? (
              <p className="mt-1 text-xs text-amber-700">No eligible partner is online for this category right now.</p>
            ) : null}
          </div>
          <div>
            <Label>Vehicle</Label>
            <Select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} disabled={!selectedPartner}>
              <option value="">Select a vehicle</option>
              {(selectedPartner?.vehicles ?? []).map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.registrationNumber} · {vehicle.categoryName} · {vehicle.capacityKg} kg
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Dispatch note</Label>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note for the partner" />
          </div>
          {assignFor ? (
            <div className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {assignFor.stops.find((s) => s.type === "PICKUP")?.city} → {assignFor.stops.find((s) => s.type === "DROPOFF")?.city} ·{" "}
              {formatDateTime(assignFor.scheduledAt ?? assignFor.createdAt)}
            </div>
          ) : null}
        </div>
      </Dialog>
    </div>
  );
}
