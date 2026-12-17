"use client";

import { DayPicker } from "@daypicker/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

function fromIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function toIsoDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function Calendar({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <DayPicker
      mode="single"
      selected={fromIsoDate(value)}
      onSelect={(date) => date && onChange(toIsoDate(date))}
      showOutsideDays
      className={cn("w-fit p-3", className)}
      components={{
        Chevron: ({ orientation, size = 16 }) =>
          orientation === "left" ? (
            <ChevronLeft size={size} aria-hidden="true" />
          ) : (
            <ChevronRight size={size} aria-hidden="true" />
          ),
      }}
      classNames={{
        months: "relative flex flex-col",
        month: "space-y-3",
        month_caption:
          "flex h-8 items-center justify-center px-10 text-sm font-semibold",
        nav: "absolute inset-x-0 top-0 flex items-center justify-between",
        button_previous:
          "inline-flex size-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-surface-hover",
        button_next:
          "inline-flex size-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-surface-hover",
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday:
          "w-9 rounded-md text-center text-[11px] font-medium text-muted-foreground",
        weeks: "mt-1",
        week: "mt-1 flex w-full",
        day: "relative size-9 p-0 text-center text-sm",
        day_button:
          "inline-flex size-8 items-center justify-center rounded-md border border-transparent font-normal text-foreground outline-none transition-colors hover:bg-surface-hover focus-visible:border-ring aria-selected:bg-primary aria-selected:text-primary-foreground",
        selected: "[&>button]:bg-primary [&>button]:text-primary-foreground",
        today: "[&>button]:font-bold [&>button]:text-primary-hover",
        outside: "text-muted-foreground opacity-50",
        disabled: "text-muted-foreground opacity-40",
        hidden: "invisible",
      }}
      aria-label="Choose due date"
    />
  );
}
