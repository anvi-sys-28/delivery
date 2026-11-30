import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Phone, Star, Truck, Clock, Route, MapPin, RefreshCw } from "lucide-react";
import type { TrackingSnapshotDto } from "@flp/shared-types";
import { api } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LiveMap } from "@/components/maps/live-map";
import { EmptyState, LoadingBlock } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badge";
import { Timeline } from "@/features/bookings/BookingDetailPage";
import { formatDateTime, timeAgo, humanize } from "@/lib/utils";

interface LocationEvent {
  bookingId: string;
  latitude: number;
  longitude: number;
  heading?: number | null;
  speedKph?: number | null;
  recordedAt: string;
  etaMinutes?: number | null;
  distanceRemainingKm?: number | null;
}

export function TrackingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingId = searchParams.get("booking");
  const [extraEvents, setExtraEvents] = useState<Record<string, LocationEvent>>({});
  const [liveSnapshots, setLiveSnapshots] = useState<Record<string, TrackingSnapshotDto>>({});

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["active-tracking"],
    queryFn: () => api.activeTracking(),
    refetchInterval: 45_000,
  });

  useEffect(() => {
    const socket = getSocket();
    const onLocation = (payload: LocationEvent) => {
      if (!payload?.bookingId) return;
      setExtraEvents((current) => ({ ...current, [payload.bookingId!]: payload }));
    };
    socket.on("driver:location:update", onLocation);
    socket.on("tracking:timeline", () => {
      void refetch();
    });
    return () => {
      socket.off("driver:location:update", onLocation);
      socket.off("tracking:timeline");
    };
  }, [refetch]);

  useEffect(() => {
    if (!bookingId) {
      setLiveSnapshots({});
      return;
    }
    const socket = getSocket();
    socket.emit("tracking:subscribe", { bookingId }, (response: { success: boolean; snapshot?: TrackingSnapshotDto }) => {
      if (response?.success && response.snapshot) {
        setLiveSnapshots((current) => ({ ...current, [bookingId]: response.snapshot as TrackingSnapshotDto }));
      }
    });
    return () => {
      socket.emit("tracking:unsubscribe", { bookingId });
    };
  }, [bookingId]);

  const shipments = useMemo(() => {
    return (data ?? []).map((snapshot) => {
      const live = extraEvents[snapshot.bookingId ?? ""];
      return live
        ? {
            ...snapshot,
            lastLocation: {
              latitude: live.latitude,
              longitude: live.longitude,
              heading: live.heading ?? null,
              speedKph: live.speedKph ?? null,
              recordedAt: live.recordedAt,
            },
            etaMinutes: live.etaMinutes ?? snapshot.etaMinutes,
            distanceRemainingKm: live.distanceRemainingKm ?? snapshot.distanceRemainingKm,
            gpsStatus: "LIVE" as const,
            isStale: false,
            updatedAt: live.recordedAt,
          }
        : snapshot;
    });
  }, [data, extraEvents]);

  const selected = bookingId ? shipments.find((s) => s.bookingId === bookingId) ?? liveSnapshots[bookingId] : shipments[0];
  const activeId = selected?.bookingId ?? shipments[0]?.bookingId ?? null;

  return (
    <div>
      <PageHeader
        title="Live tracking"
        description="Real GPS positions streamed from partner apps. Positions older than 2 minutes are flagged as stale."
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {isLoading ? <LoadingBlock label="Loading active shipments" /> : null}

      {!isLoading && shipments.length === 0 ? (
        <Card>
          <EmptyState
            title="No vehicles are currently tracked"
            description="Live positions appear once a partner accepts a booking and starts sharing GPS. No simulated movement is ever displayed."
          />
        </Card>
      ) : null}

      {shipments.length > 0 ? (
        <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>Active shipments</CardTitle>
              <span className="text-[11px] text-muted-foreground">{shipments.length}</span>
            </CardHeader>
            <div className="max-h-[640px] divide-y overflow-y-auto scroll-thin">
              {shipments.map((shipment) => (
                <button
                  key={shipment.bookingId}
                  type="button"
                  onClick={() => setSearchParams({ booking: shipment.bookingId as string })}
                  className={`w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                    shipment.bookingId === activeId ? "bg-accent/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">{shipment.driver?.name ?? "Unassigned"}</p>
                    <StatusBadge status={shipment.gpsStatus} />
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-600">
                    {shipment.pickup?.label?.split(",")[0] ?? "—"} → {shipment.dropoff?.label?.split(",")[0] ?? "—"}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {humanize(shipment.status)} · {shipment.updatedAt ? timeAgo(shipment.updatedAt) : "no GPS yet"}
                  </p>
                </button>
              ))}
            </div>
          </Card>

          {selected ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="surface flex items-center gap-3 p-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
                    <Truck className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{selected.driver?.name ?? "Awaiting partner"}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {selected.vehicle ? `${selected.vehicle.registrationNumber} · ${selected.vehicle.categoryName ?? ""}` : "No vehicle assigned"}
                    </p>
                  </div>
                </div>
                <div className="surface flex items-center gap-3 p-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-sky-50 text-sky-700">
                    <Clock className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {selected.etaMinutes !== null && selected.etaMinutes !== undefined ? `Arriving in ~${selected.etaMinutes} min` : "ETA unavailable"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {selected.distanceRemainingKm !== null && selected.distanceRemainingKm !== undefined
                        ? `${selected.distanceRemainingKm} km remaining`
                        : "Waiting for GPS"}
                    </p>
                  </div>
                </div>
                <div className="surface flex items-center gap-3 p-3">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-violet-50 text-violet-700">
                    <Route className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{humanize(selected.status)}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {selected.updatedAt ? `GPS ${timeAgo(selected.updatedAt)}` : "No position yet"}
                    </p>
                  </div>
                </div>
              </div>

              <Card>
                <CardContent className="p-3">
                  <LiveMap
                    className="h-[380px]"
                    pickup={selected.pickup}
                    dropoff={selected.dropoff}
                    driver={
                      selected.lastLocation
                        ? {
                            latitude: selected.lastLocation.latitude,
                            longitude: selected.lastLocation.longitude,
                            heading: selected.lastLocation.heading,
                            recordedAt: selected.lastLocation.recordedAt,
                          }
                        : null
                    }
                    gpsStatus={selected.gpsStatus}
                  />
                  {selected.driver ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
                      <div className="flex items-center gap-2 text-xs text-slate-700">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-100">
                          {selected.driver.name.slice(0, 1)}
                        </span>
                        <span className="font-medium">{selected.driver.name}</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-600">
                          <Star className="h-3 w-3 fill-current" /> {selected.driver.rating.toFixed(1)}
                        </span>
                      </div>
                      <a href={`tel:${selected.driver.phone}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                        <Phone className="h-3.5 w-3.5" /> {selected.driver.phone}
                      </a>
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>SERVICE TIMELINE</CardTitle>
                    <span className="text-[11px] text-muted-foreground">{selected.timeline.length} events</span>
                  </CardHeader>
                  <CardContent>
                    <Timeline events={selected.timeline} />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Pickup & drop-off</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-slate-700">
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
                      <div>
                        <p className="font-medium">Pickup</p>
                        <p className="text-muted-foreground">{selected.pickup?.label ?? "—"}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 text-red-600" />
                      <div>
                        <p className="font-medium">Drop-off</p>
                        <p className="text-muted-foreground">{selected.dropoff?.label ?? "—"}</p>
                      </div>
                    </div>
                    {selected.lastLocation ? (
                      <p className="rounded-md bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                        Last record: {selected.lastLocation.latitude.toFixed(5)}, {selected.lastLocation.longitude.toFixed(5)} at{" "}
                        {formatDateTime(selected.lastLocation.recordedAt)}
                      </p>
                    ) : (
                      <p className="rounded-md bg-amber-50 px-3 py-2 text-[11px] text-amber-700">
                        This trip has no GPS records yet. The app shows the last known state instead of simulated movement.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
