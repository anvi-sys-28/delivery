import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { humanize } from "@/lib/utils";

type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "violet";

const tones: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  warning: "bg-amber-50 text-amber-700 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
  info: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", tones[tone], className)}
      {...props}
    >
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, Tone> = {
  ACTIVE: "success",
  VERIFIED: "success",
  APPROVED: "success",
  CAPTURED: "success",
  PAID: "success",
  DELIVERED: "success",
  COMPLETED: "success",
  LIVE: "success",
  ONLINE: "success",
  PENDING: "warning",
  PENDING_VERIFICATION: "warning",
  UNDER_REVIEW: "warning",
  PENDING_PAYMENT: "warning",
  PENDING_ASSIGNMENT: "warning",
  SEARCHING_PARTNER: "warning",
  AWAITING_QUOTATION: "warning",
  REQUESTED: "warning",
  PLACED: "info",
  CONFIRMED: "info",
  PROCESSING: "info",
  PACKED: "info",
  READY_FOR_DISPATCH: "info",
  ASSIGNED: "info",
  PARTNER_ACCEPTED: "info",
  EN_ROUTE_PICKUP: "info",
  AT_PICKUP: "info",
  LOADED: "info",
  IN_TRANSIT: "violet",
  OUT_FOR_DELIVERY: "violet",
  NEARING_DESTINATION: "violet",
  DISPATCHED: "violet",
  SUSPENDED: "danger",
  REJECTED: "danger",
  CANCELLED: "danger",
  FAILED: "danger",
  OFFLINE: "danger",
  STALE: "warning",
  EXPIRED: "danger",
  DRAFT: "neutral",
  INACTIVE: "neutral",
  ARCHIVED: "neutral",
  QUOTED: "info",
  SENT: "info",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={STATUS_TONES[status] ?? "neutral"} className={className}>
      {humanize(status)}
    </Badge>
  );
}
