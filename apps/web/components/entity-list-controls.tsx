"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/controls";

export function SortableHeader({
  label,
  field,
  sort,
  direction,
  onSort,
}: {
  label: string;
  field: string;
  sort: string;
  direction: "asc" | "desc";
  onSort: (field: string) => void;
}) {
  const active = sort === field;
  return (
    <th
      scope="col"
      aria-sort={
        active ? (direction === "asc" ? "ascending" : "descending") : "none"
      }
      className="sticky top-0 z-20 h-11 bg-secondary px-4 font-semibold"
    >
      <button
        type="button"
        className="inline-flex items-center gap-1.5 rounded-sm border border-transparent outline-none hover:text-foreground focus-visible:border-ring"
        onClick={() => onSort(field)}
        aria-label={`Sort by ${label}${active ? `, ${direction === "asc" ? "ascending" : "descending"}` : ""}`}
      >
        {label}
        {active ? (
          direction === "asc" ? (
            <ArrowUp className="size-3.5" aria-hidden="true" />
          ) : (
            <ArrowDown className="size-3.5" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown className="size-3.5 opacity-50" aria-hidden="true" />
        )}
      </button>
    </th>
  );
}

export function EntityListPagination({
  page,
  pageSize,
  totalItems,
  shown,
  itemLabel,
  loading,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  shown: number;
  itemLabel: string;
  loading: boolean;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const totalPages = Math.ceil(totalItems / pageSize);
  return (
    <div className="flex flex-col gap-3 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <span>
        Showing {shown} of {totalItems} {itemLabel}
      </span>
      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
        <label className="inline-flex items-center gap-2 whitespace-nowrap">
          <span>Rows per page</span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => onPageSize(Number(value))}
          >
            <SelectTrigger
              aria-label="Rows per page"
              className="h-9 min-w-[68px] rounded-md px-2.5"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 50].map((size) => (
                <SelectItem
                  key={size}
                  value={String(size)}
                  showIndicator={false}
                >
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <Button
          variant="ghost"
          size="sm"
          disabled={page <= 1 || loading}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </Button>
        <span>
          Page {page} of {Math.max(1, totalPages)}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={page >= totalPages || loading}
          onClick={() => onPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export function ActiveFilterChips({
  items,
  onRemove,
}: {
  items: { key: string; label: string }[];
  onRemove: (key: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Remove ${label} filter`}
          onClick={() => onRemove(key)}
        >
          {label} <span aria-hidden="true">×</span>
        </button>
      ))}
    </div>
  );
}
