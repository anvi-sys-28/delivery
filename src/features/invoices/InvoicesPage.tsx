import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import type { InvoiceDto } from "@flp/shared-types";
import { api } from "@/lib/api";
import { downloadFromApi } from "@/lib/download";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { formatMoney, formatDate } from "@/lib/utils";

export function InvoicesPage() {
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["invoices", page, type],
    queryFn: () => api.invoices({ page, pageSize: 20, type }),
  });

  const columns: Column<InvoiceDto & Record<string, unknown>>[] = [
    {
      key: "invoiceNumber",
      header: "Invoice",
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900">{row.invoiceNumber}</p>
          <p className="text-[11px] text-muted-foreground">{row.gstin ?? "No GSTIN"}</p>
        </div>
      ),
    },
    { key: "type", header: "Type", render: (row) => <span className="text-xs">{row.type}</span> },
    { key: "customerName", header: "Billed to", render: (row) => <span className="text-xs">{row.customerName}</span> },
    { key: "issuedAt", header: "Issued", render: (row) => <span className="text-xs text-muted-foreground">{formatDate(row.issuedAt)}</span> },
    { key: "taxPaise", header: "GST", render: (row) => <span className="text-xs">{formatMoney(row.taxPaise)}</span> },
    { key: "totalPaise", header: "Total", className: "text-right", headerClassName: "text-right", render: (row) => <span className="font-medium">{formatMoney(row.totalPaise)}</span> },
    { key: "status", header: "Status", render: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            try {
              await downloadFromApi(`/api/v1/invoices/${row.id}/pdf`, `${row.invoiceNumber}.pdf`);
            } catch {
              toast({ title: "Download failed", description: "The PDF could not be generated.", tone: "error" });
            }
          }}
        >
          <Download className="h-3.5 w-3.5" /> PDF
        </Button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Invoices" description="GST-compliant invoices generated from confirmed orders and bookings." />
      <Card>
        <div className="flex items-center gap-2 border-b p-3">
          <Select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} className="w-auto min-w-[160px]">
            <option value="">All invoice types</option>
            {["ORDER", "TRANSPORT", "CREDIT_NOTE"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </Select>
        </div>
        <DataTable columns={columns} rows={data?.items as (InvoiceDto & Record<string, unknown>)[] | undefined} loading={isLoading} rowKey={(row) => row.id} emptyTitle="No invoices" />
        {data ? <Pagination page={page} totalPages={data.meta.totalPages} total={data.meta.total} onPage={setPage} /> : null}
      </Card>
    </div>
  );
}
