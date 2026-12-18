"use client";

import type { FormEvent, ReactNode } from "react";
import { useState } from "react";
import { Columns3, ListFilter, Search } from "lucide-react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
} from "@/components/ui/controls";

export function EntityListToolbar({
  entityLabel,
  maxSearchLength = 200,
  search,
  onSearchChange,
  filters,
  filterCount,
  onFilterOpen,
  onApplyFilters,
  onClearFilters,
  columns,
  visibleColumns,
  defaultColumns,
  mandatoryColumn,
  onApplyColumns,
}: {
  entityLabel: string;
  maxSearchLength?: number;
  search: string;
  onSearchChange: (value: string) => void;
  filters: ReactNode;
  filterCount: number;
  onFilterOpen: () => void;
  onApplyFilters: (event: FormEvent<HTMLFormElement>) => boolean | void;
  onClearFilters: () => void;
  columns: readonly string[];
  visibleColumns: readonly string[];
  defaultColumns: readonly string[];
  mandatoryColumn: string;
  onApplyColumns: (columns: string[]) => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [columnDraft, setColumnDraft] = useState<string[]>([]);

  return (
    <div className="mt-8 flex flex-wrap items-center gap-2.5">
      <label className="flex h-10 min-w-52 flex-1 items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-muted-foreground transition-colors focus-within:border-ring">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <Input
          aria-label={`Search ${entityLabel.toLowerCase()}`}
          placeholder={`Search ${entityLabel.toLowerCase()}...`}
          maxLength={maxSearchLength}
          className="h-full border-0 bg-transparent p-0 shadow-none hover:border-0 focus-visible:border-0"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </label>

      <Dialog
        open={filtersOpen}
        onOpenChange={(open) => {
          if (open) onFilterOpen();
          setFiltersOpen(open);
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            aria-label={`Filters${filterCount ? `, ${filterCount} active` : ""}`}
            title="Filters"
            className="relative border-input"
          >
            <ListFilter className="size-[18px]" aria-hidden="true" />
            {filterCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -right-1.5 -top-1.5 grid size-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] leading-none text-primary-foreground"
              >
                {filterCount}
              </span>
            )}
          </Button>
        </DialogTrigger>
        <DialogContent className="w-[720px] max-w-[calc(100vw-2rem)] overflow-x-hidden">
          <DialogHeader className="border-b border-border pb-3">
            <DialogTitle>{entityLabel} filters</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              const applied = onApplyFilters(event);
              if (applied !== false) setFiltersOpen(false);
            }}
          >
            {filters}
            <DialogFooter className="border-t border-border pt-4 sm:col-span-2 sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                className="sm:mr-auto"
                onClick={() => {
                  onClearFilters();
                  setFiltersOpen(false);
                }}
              >
                Clear all
              </Button>
              <div className="flex justify-end gap-2">
                <DialogClose asChild>
                  <Button type="button">Cancel</Button>
                </DialogClose>
                <Button type="submit" variant="primary">
                  Apply filters
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={columnsOpen}
        onOpenChange={(open) => {
          if (open) setColumnDraft([...visibleColumns]);
          setColumnsOpen(open);
        }}
      >
        <DialogTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            aria-label="Display columns"
            title="Display columns"
            className="border-input"
          >
            <Columns3 className="size-[18px]" aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader className="border-b border-border pb-3">
            <DialogTitle>Display columns</DialogTitle>
          </DialogHeader>
          <div
            className="grid gap-x-8 sm:grid-cols-2"
            role="group"
            aria-label="Available columns"
          >
            {columns.map((column) => {
              const id = `display-${entityLabel.toLowerCase()}-${column.toLowerCase().replaceAll(" ", "-")}`;
              const required = column === mandatoryColumn;
              return (
                <label
                  key={column}
                  htmlFor={id}
                  className={`flex min-h-10 items-center gap-2.5 text-sm ${required ? "cursor-default" : "cursor-pointer"}`}
                >
                  <Checkbox
                    id={id}
                    checked={required || columnDraft.includes(column)}
                    disabled={required}
                    onCheckedChange={(checked) =>
                      setColumnDraft((current) =>
                        checked
                          ? [...current, column]
                          : current.filter((item) => item !== column),
                      )
                    }
                  />
                  {column}
                  {required && (
                    <span className="sr-only">(always visible)</span>
                  )}
                </label>
              );
            })}
          </div>
          <DialogFooter className="border-t border-border pt-4 sm:justify-between">
            <Button
              variant="ghost"
              className="sm:mr-auto"
              onClick={() => setColumnDraft([...defaultColumns])}
            >
              Reset to defaults
            </Button>
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                variant="primary"
                onClick={() => {
                  onApplyColumns([
                    mandatoryColumn,
                    ...columns.filter(
                      (column) =>
                        column !== mandatoryColumn &&
                        columnDraft.includes(column),
                    ),
                  ]);
                  setColumnsOpen(false);
                }}
              >
                Apply columns
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
