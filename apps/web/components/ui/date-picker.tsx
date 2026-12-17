"use client";

import { useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { Button, Popover, PopoverContent, PopoverTrigger } from "./controls";
import { Calendar } from "./calendar";
import { cn } from "@/lib/utils";

function formatDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(year, month - 1, day, 12));
}

export function DatePicker({
  id,
  value,
  onChange,
  label = "Select date",
  describedBy,
  invalid = false,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative min-w-0 w-full">
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn(
              "w-full min-w-0 justify-start gap-2 border-input px-2.5 pr-11 text-left font-normal hover:bg-surface-hover",
              invalid && "border-destructive",
            )}
            aria-label={`${label}${value ? `: ${formatDate(value)}` : ""}`}
            aria-haspopup="dialog"
            aria-describedby={describedBy}
            aria-invalid={invalid}
          >
            <CalendarDays
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className={cn("truncate", !value && "text-muted-foreground")}>
              {value ? formatDate(value) : label}
            </span>
          </Button>
        </PopoverTrigger>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => onChange("")}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          value={value}
          onChange={(date) => {
            onChange(date);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
