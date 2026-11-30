import { useEffect, useMemo, useRef, useState } from "react";
import { Navigation, MapPin, Truck, AlertCircle } from "lucide-react";
import { cn, timeAgo } from "@/lib/utils";

declare global {
  interface Window {
    google: any;
  }
}

const MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? "";

let mapsPromise: Promise<void> | null = null;

function loadGoogleMaps(): Promise<void> {
  if (!MAPS_KEY) return Promise.reject(new Error("no-key"));
  if (window.google?.maps) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${MAPS_KEY}&libraries=geometry`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("maps-load-failed"));
    document.head.appendChild(script);
  });
  return mapsPromise;
}

export interface MapPoint {
  latitude: number;
  longitude: number;
  label?: string;
}

interface LiveMapProps {
  pickup?: MapPoint | null;
  dropoff?: MapPoint | null;
  driver?: (MapPoint & { heading?: number | null; recordedAt?: string | null }) | null;
  route?: MapPoint[];
  className?: string;
  gpsStatus?: "LIVE" | "STALE" | "OFFLINE";
}

/**
 * Renders Google Maps when VITE_GOOGLE_MAPS_API_KEY is configured. Without a
 * key an explicit schematic fallback is shown - never a fake satellite view.
 */
export function LiveMap({ pickup, dropoff, driver, route, className, gpsStatus }: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const [mode, setMode] = useState<"google" | "fallback" | "loading">(MAPS_KEY ? "loading" : "fallback");

  useEffect(() => {
    if (!MAPS_KEY) return;
    let cancelled = false;
    loadGoogleMaps()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        if (!mapRef.current) {
          mapRef.current = new window.google.maps.Map(containerRef.current, {
            center: { lat: pickup?.latitude ?? 12.9716, lng: pickup?.longitude ?? 77.5946 },
            zoom: 12,
            disableDefaultUI: true,
            zoomControl: true,
            gestureHandling: "greedy",
          });
        }
        setMode("google");
      })
      .catch(() => setMode("fallback"));
    return () => {
      cancelled = true;
    };
  }, [pickup?.latitude, pickup?.longitude]);

  useEffect(() => {
    if (mode !== "google" || !mapRef.current || !window.google?.maps) return;
    const map = mapRef.current;
    for (const marker of markersRef.current) marker.setMap(null);
    markersRef.current = [];
    const bounds = new window.google.maps.LatLngBounds();

    const addMarker = (point: MapPoint, color: string, title: string) => {
      const marker = new window.google.maps.Marker({
        position: { lat: point.latitude, lng: point.longitude },
        map,
        title,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 2,
        },
      });
      markersRef.current.push(marker);
      bounds.extend({ lat: point.latitude, lng: point.longitude });
    };

    if (pickup) addMarker(pickup, "#059669", "Pickup");
    if (dropoff) addMarker(dropoff, "#dc2626", "Drop-off");
    if (driver) {
      const marker = new window.google.maps.Marker({
        position: { lat: driver.latitude, lng: driver.longitude },
        map,
        title: "Driver",
        icon: {
          path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
          scale: 6,
          rotation: driver.heading ?? 0,
          fillColor: "#2563eb",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 1.5,
        },
      });
      markersRef.current.push(marker);
      bounds.extend({ lat: driver.latitude, lng: driver.longitude });
    }

    const pathPoints = route && route.length > 1 ? route : [pickup, driver, dropoff].filter(Boolean) as MapPoint[];
    if (pathPoints.length > 1) {
      const polyline = new window.google.maps.Polyline({
        path: pathPoints.map((p) => ({ lat: p.latitude, lng: p.longitude })),
        strokeColor: "#2563eb",
        strokeOpacity: 0.75,
        strokeWeight: 4,
        map,
      });
      markersRef.current.push(polyline);
    }

    if (!bounds.isEmpty()) map.fitBounds(bounds, 64);
  }, [mode, pickup, dropoff, driver, route]);

  const fallback = useMemo(() => {
    const points = [pickup, driver, dropoff].filter(Boolean) as MapPoint[];
    if (points.length === 0) return null;
    const lats = points.map((p) => p.latitude);
    const lngs = points.map((p) => p.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const padLat = Math.max(0.01, (maxLat - minLat) * 0.25);
    const padLng = Math.max(0.01, (maxLng - minLng) * 0.25);
    const project = (point: MapPoint) => ({
      x: ((point.longitude - (minLng - padLng)) / (maxLng - minLng + padLng * 2)) * 100,
      y: 100 - ((point.latitude - (minLat - padLat)) / (maxLat - minLat + padLat * 2)) * 100,
    });
    return {
      pickup: pickup ? project(pickup) : null,
      dropoff: dropoff ? project(dropoff) : null,
      driver: driver ? project(driver) : null,
    };
  }, [pickup, dropoff, driver]);

  return (
    <div className={cn("relative overflow-hidden rounded-lg border bg-[#eef4f1]", className)}>
      {mode === "google" ? <div ref={containerRef} className="h-full w-full" /> : null}

      {mode !== "google" ? (
        <div className="relative h-full w-full bg-[radial-gradient(circle_at_20%_20%,#e2f5ec,transparent_45%),radial-gradient(circle_at_80%_70%,#e6effa,transparent_45%),#f4f7f6]">
          <svg className="absolute inset-0 h-full w-full opacity-60" aria-hidden="true">
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#d5e0db" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />
            {fallback ? (
              <>
                <line x1={`${fallback.pickup?.x ?? 20}%`} y1={`${fallback.pickup?.y ?? 30}%`} x2={`${fallback.driver?.x ?? 50}%`} y2={`${fallback.driver?.y ?? 50}%`} stroke="#2563eb" strokeWidth="3" strokeDasharray="6 4" />
                <line x1={`${fallback.driver?.x ?? 50}%`} y1={`${fallback.driver?.y ?? 50}%`} x2={`${fallback.dropoff?.x ?? 80}%`} y2={`${fallback.dropoff?.y ?? 70}%`} stroke="#2563eb" strokeWidth="3" strokeDasharray="6 4" />
              </>
            ) : null}
          </svg>
          {fallback?.pickup ? <Pin x={fallback.pickup.x} y={fallback.pickup.y} color="emerald" icon={<MapPin className="h-3 w-3" />} label="Pickup" /> : null}
          {fallback?.dropoff ? <Pin x={fallback.dropoff.x} y={fallback.dropoff.y} color="red" icon={<MapPin className="h-3 w-3" />} label="Drop-off" /> : null}
          {fallback?.driver ? <Pin x={fallback.driver.x} y={fallback.driver.y} color="blue" icon={<Truck className="h-3 w-3" />} label="Driver" /> : null}
          {!fallback ? (
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <Navigation className="mx-auto h-5 w-5 text-slate-400" />
                <p className="mt-1 text-xs font-medium text-slate-600">No live position yet</p>
              </div>
            </div>
          ) : null}
          <div className="absolute bottom-2 left-2 rounded-md bg-white/90 px-2 py-1 text-[10px] text-slate-600 shadow-sm">
            {MAPS_KEY ? "Google Maps unavailable · schematic view" : "Map provider key not configured · schematic view"}
          </div>
        </div>
      ) : null}

      {gpsStatus ? (
        <div
          className={cn(
            "absolute left-3 top-3 flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-semibold shadow-sm",
            gpsStatus === "LIVE" ? "bg-emerald-600 text-white" : gpsStatus === "STALE" ? "bg-amber-500 text-white" : "bg-slate-600 text-white",
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" /> GPS {gpsStatus}
        </div>
      ) : null}

      {driver?.recordedAt ? (
        <div className="absolute right-3 top-3 rounded-md bg-white/95 px-2 py-1 text-[10px] text-slate-600 shadow-sm">
          Updated {timeAgo(driver.recordedAt)}
        </div>
      ) : null}

      {gpsStatus === "STALE" ? (
        <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-700 shadow-sm">
          <AlertCircle className="h-3 w-3" /> Last known location
        </div>
      ) : null}
    </div>
  );
}

function Pin({
  x,
  y,
  color,
  icon,
  label,
}: {
  x: number;
  y: number;
  color: "emerald" | "red" | "blue";
  icon: React.ReactNode;
  label: string;
}) {
  const classes = {
    emerald: "bg-emerald-600 ring-emerald-200",
    red: "bg-red-600 ring-red-200",
    blue: "bg-blue-600 ring-blue-200",
  } as const;
  return (
    <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
      <div className={cn("flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold text-white shadow ring-4", classes[color])}>
        {icon}
        {label}
      </div>
    </div>
  );
}
