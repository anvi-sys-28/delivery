import type { ReactNode } from "react";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, LoadingBlock } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  className?: string;
  headerClassName?: string;
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  loading,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  onRowClick,
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[] | undefined;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  rowKey?: (row: T) => string;
}) {
  if (loading) return <LoadingBlock />;
  if (!rows || rows.length === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />;

  return (
    <Table>
      <THead>
        <TR className="hover:bg-transparent">
          {columns.map((column) => (
            <TH key={column.key} className={cn(column.headerClassName)}>
              {column.header}
            </TH>
          ))}
        </TR>
      </THead>
      <TBody>
        {rows.map((row, index) => (
          <TR
            key={rowKey ? rowKey(row) : String(row.id ?? index)}
            className={onRowClick ? "cursor-pointer" : undefined}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
          >
            {columns.map((column) => (
              <TD key={column.key} className={column.className}>
                {column.render ? column.render(row) : String(row[column.key] ?? "—")}
              </TD>
            ))}
          </TR>
        ))}
      </TBody>
    </Table>
  );
}
