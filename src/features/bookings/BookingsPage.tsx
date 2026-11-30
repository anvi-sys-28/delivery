import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Download, Search, Truck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/misc";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDateTime } from "@/lib/utils";
import { downloadFromApi } from "@/lib/download";
import type { BookingDto } from "@flp/shared-types";

const STATUSES = [
  "PENDING_ASSIGNMENT",
  "SEARCHING_PARTNER",
  "ASSIGNED",
  "PARTNER_ACCEPTED",
  "EN_ROUTE_PICKUP",
  "AT_PICKUP",
  "LOADED",
  "IN_TRANSIT",
  "NEARING_DESTINATION",
  "DELIVERED",
  "COMPLETED",
  "CANCELLED",
];

export function BookingsPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [bookingType, setBookingType] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);

  const { data, isLoading } = useQuery({
    queryKey: ["bookings", page, status, bookingType, debouncedSearch],
    queryFn: () => api.bookings({ page, pageSize: 20, status, bookingType, search: debouncedSearch }),
  });

  const exportMutation = useMutation({
    mutationFn: () => downloadFromApi("/api/v1/reports/export/bookings", `bookings-${new Date().toISOString().slice(0, 10)}.csv`),
    onSuccess: () => toast({ title: "Export ready" }),
    onError: (error) => toast({ title: "Export failed", description: error instanceof ApiError ? error.message : "Try again", tone: "error" }),
  });

  const columns: Column<BookingDto & Record<string, unknown>>[] = [
    {
      key: "bookingNumber",
      header: "Booking",
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.bookingNumber}</p>
          <p className="text-[11px] text-muted-foreground">{formatDateTime(row.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "route",
      header: "Route",
      render: (row) => {
        const pickup = row.stops.find((s) => s.type === "PICKUP");
        const drop = [...row.stops].reverse().find((s) => s.type === "DROPOFF");
        return (
          <div>
            <p className="text-xs text-slate-800">
              {pickup?.city ?? "—"} → {drop?.city ?? "—"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {row.distanceKm} km · {row.vehicleCategoryName ?? "—"} · {row.cargo.weightKg} kg
            </p>
          </div>
        );
      },
    },
    { key: "customerName", header: "Customer", render: (row) => <span className="text-xs">{row.businessName ?? row.customerName ?? "—"}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    { key: "partner", header: "Partner", render: (row) => <span className="text-xs">{row.assignedPartner?.fullName ?? "Unassigned"}</span> },
    { key: "totalPaise", header: "Total", headerClassName: "text-right", className: "text-right", render: (row) => formatMoney(row.totalPaise) },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            navigate(`/bookings/${row.id}`);
          }}
        >
          Open
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Logistics bookings"
        description="Factory, cargo and delivery trips across every vehicle category."
        actions={
          <Button variant="outline" size="sm" loading={exportMutation.isPending} onClick={() => exportMutation.mutate()}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search booking number, customer, business"
              className="pl-9"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[170px]"
          >
            <option value="">All statuses</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
          <Select
            value={bookingType}
            onChange={(event) => {
              setBookingType(event.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[150px]"
          >
            <option value="">All types</option>
            <option value="IMMEDIATE">Immediate</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="QUOTATION">Quotation</option>
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={data?.items as (BookingDto & Record<string, unknown>)[] | undefined}
          loading={isLoading}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/bookings/${row.id}`)}
          emptyTitle="No bookings found"
          emptyDescription="Factory and cargo bookings will appear here as soon as customers create them."
        />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>

      <div className="mt-4 flex items-center gap-2 rounded-lg border border-dashed bg-white px-4 py-3 text-xs text-muted-foreground">
        <Truck className="h-4 w-4 text-slate-400" />
        Auto-dispatch offers every booking to the nearest verified partner. Use the dispatch board to intervene manually.
      </div>
    </div>
  );
}
