"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import {
  Button,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
  selectTriggerClassName,
} from "./controls";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { cn } from "@/lib/utils";
import {
  normalizeSearchableSelectOptions,
  type SearchableSelectOptionInput,
} from "@/lib/searchable-select-options";

export function SearchableSelect({
  id,
  label,
  options,
  value,
  onChange,
  multiple = false,
  max = 5,
  required = false,
  describedBy,
  invalid = false,
}: {
  id: string;
  label: string;
  options: SearchableSelectOptionInput[];
  value: string | string[];
  onChange: (value: string | string[]) => void;
  multiple?: boolean;
  max?: number;
  required?: boolean;
  describedBy?: string;
  invalid?: boolean;
}) {
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  const selectedKey = selected.join("\u0000");
  const normalizedOptions = normalizeSearchableSelectOptions(options);
  const optionsByValue = new Map(
    normalizedOptions.map((option) => [option.value, option]),
  );
  const selectedOptions = selected.map(
    (item) =>
      optionsByValue.get(item) ?? { key: item, value: item, label: item },
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [chipsExpanded, setChipsExpanded] = useState(false);
  const [visibleChipCount, setVisibleChipCount] = useState(selected.length);
  const selectedChipsRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shown = useMemo(
    () =>
      normalizedOptions.filter((option) =>
        `${option.label} ${option.searchText ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [normalizedOptions, query],
  );

  useLayoutEffect(() => {
    setChipsExpanded(false);
    if (!multiple) return;
    const container = selectedChipsRef.current;
    if (!container) return;

    const measure = () => {
      const chipWidths = Array.from(
        container.querySelectorAll<HTMLElement>("[data-measure-chip]"),
      ).map((chip) => chip.getBoundingClientRect().width);
      const badge = container.querySelector<HTMLElement>(
        "[data-measure-overflow]",
      );
      if (!badge) return;

      const gap = 4;
      const available = container.clientWidth;
      let count = selected.length;
      for (; count >= 0; count -= 1) {
        const hasOverflow = count < selected.length;
        badge.textContent = hasOverflow ? `+${selected.length - count}` : "";
        const chipsWidth = chipWidths
          .slice(0, count)
          .reduce((total, width) => total + width, 0);
        const gaps =
          Math.max(0, count - 1) + (hasOverflow && count > 0 ? 1 : 0);
        const totalWidth =
          chipsWidth + (hasOverflow ? badge.offsetWidth : 0) + gaps * gap;
        if (totalWidth <= available) break;
      }
      setVisibleChipCount(Math.max(0, count));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [multiple, selectedKey, selected.length]);

  function choose(option: string) {
    if (multiple) {
      const next = selected.includes(option)
        ? selected.filter((item) => item !== option)
        : selected.length < max
          ? [...selected, option]
          : selected;
      onChange(next);
      return;
    }
    onChange(option);
    setOpen(false);
    setQuery("");
  }

  function clearSelection() {
    onChange(multiple ? [] : "");
  }

  const triggerClass = cn(
    selectTriggerClassName,
    invalid && "border-destructive",
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      {multiple ? (
        <PopoverAnchor asChild>
          <div
            className={cn(
              "flex min-h-10 w-full min-w-0 gap-1.5 rounded-lg border border-input bg-card px-3",
              chipsExpanded ? "items-start py-2" : "items-center py-0",
              selected.length > 0 && "cursor-pointer",
              invalid && "border-destructive",
            )}
            onClick={() => {
              if (selected.length > 0) setOpen(true);
            }}
          >
            {selected.length > 0 && (
              <div
                ref={selectedChipsRef}
                className="relative flex min-w-0 flex-1 items-center gap-1"
              >
                <div
                  id={`${id}-selected-options`}
                  className={cn(
                    "flex min-w-0 items-center gap-1",
                    chipsExpanded ? "w-full flex-wrap" : "flex-nowrap",
                  )}
                >
                  {selectedOptions
                    .slice(
                      0,
                      chipsExpanded ? selected.length : visibleChipCount,
                    )
                    .map((item) => (
                      <span
                        key={item.value}
                        className="inline-flex max-w-full items-center gap-1 rounded-md bg-accent px-2 py-1 text-xs text-accent-foreground"
                      >
                        <span className="max-w-36 truncate">{item.label}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="size-5 min-h-5 shrink-0 text-muted-foreground hover:text-foreground"
                          aria-label={`Remove ${item.label}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            choose(item.value);
                          }}
                        >
                          <X className="size-3" aria-hidden="true" />
                        </Button>
                      </span>
                    ))}
                  {!chipsExpanded && visibleChipCount < selected.length && (
                    <span className="group relative shrink-0">
                      <button
                        type="button"
                        aria-expanded={chipsExpanded}
                        aria-controls={`${id}-selected-options`}
                        aria-describedby={`${id}-overflow-tooltip`}
                        className="cursor-pointer rounded px-1 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        onClick={(event) => {
                          event.stopPropagation();
                          setChipsExpanded(true);
                        }}
                      >
                        +{selected.length - visibleChipCount}
                      </button>
                      <span
                        id={`${id}-overflow-tooltip`}
                        role="tooltip"
                        className="invisible absolute bottom-full left-0 z-50 mb-2 min-w-max rounded-lg border border-border bg-popover px-3 py-2 text-sm text-popover-foreground opacity-0 shadow-[0_8px_24px_rgb(41_39_36/10%)] transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
                      >
                        {selectedOptions.slice(visibleChipCount).map((item) => (
                          <span key={item.value} className="block">
                            {item.label}
                          </span>
                        ))}
                      </span>
                    </span>
                  )}
                </div>
                <div
                  className="pointer-events-none invisible absolute left-0 top-0 flex w-max flex-nowrap gap-1"
                  aria-hidden="true"
                >
                  {selectedOptions.map((item) => (
                    <span
                      key={`measure-${item.value}`}
                      data-measure-chip
                      className="inline-flex max-w-full items-center gap-1 rounded-md bg-accent px-2 py-1 text-xs text-accent-foreground"
                    >
                      <span className="max-w-36 truncate">{item.label}</span>
                      <span className="size-5 shrink-0" />
                    </span>
                  ))}
                  <span
                    data-measure-overflow
                    className="shrink-0 px-1 text-xs font-semibold text-muted-foreground"
                  >
                    +{selected.length}
                  </span>
                </div>
              </div>
            )}
            <PopoverTrigger asChild>
              <Button
                ref={triggerRef}
                id={id}
                type="button"
                variant="ghost"
                className={cn(
                  "h-10 min-h-10 min-w-0 rounded-lg border-0 bg-transparent text-left font-normal shadow-none hover:bg-transparent active:bg-transparent focus-visible:border-transparent",
                  selected.length
                    ? "w-2 flex-none justify-center px-0"
                    : "w-full flex-1 justify-between px-0",
                )}
                aria-label={`${label}${required ? ", required" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-describedby={describedBy}
                aria-invalid={invalid}
              >
                {!selected.length && (
                  <span className="truncate text-sm text-muted-foreground">
                    Select {label.toLowerCase()}
                  </span>
                )}
                {!selected.length && (
                  <ChevronDown
                    className="ml-auto size-4 shrink-0 opacity-60"
                    aria-hidden="true"
                  />
                )}
              </Button>
            </PopoverTrigger>
            {selected.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="size-8 min-h-8 shrink-0 text-muted-foreground"
                aria-label={`Clear ${label.toLowerCase()}`}
                onClick={(event) => {
                  event.stopPropagation();
                  clearSelection();
                }}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </PopoverAnchor>
      ) : (
        <div className="relative min-w-0 w-full">
          <PopoverTrigger asChild>
            <Button
              ref={triggerRef}
              id={id}
              type="button"
              variant="outline"
              className={cn(triggerClass, "w-full", selected.length && "pr-16")}
              aria-label={`${label}${required ? ", required" : ""}`}
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-describedby={describedBy}
              aria-invalid={invalid}
            >
              <span
                className={cn(
                  "truncate",
                  !selected.length && "text-muted-foreground",
                )}
              >
                {selectedOptions[0]?.label || `Select ${label.toLowerCase()}`}
              </span>
              {!selected.length && (
                <ChevronDown
                  className="size-4 shrink-0 opacity-60"
                  aria-hidden="true"
                />
              )}
            </Button>
          </PopoverTrigger>
          {selected.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
              aria-label={`Clear ${label.toLowerCase()}`}
              onClick={clearSelection}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
      <PopoverContent
        align="start"
        className="p-0"
        onEscapeKeyDown={(event) => {
          // Keep the first Escape inside a nested dialog focused on its select.
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          requestAnimationFrame(() => triggerRef.current?.focus());
        }}
      >
        <Command shouldFilter={false}>
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={`Search ${label.toLowerCase()}`}
            aria-label={`Search ${label.toLowerCase()}`}
          />
          <CommandList
            aria-label={label}
            aria-multiselectable={multiple}
            className="[&_[cmdk-item]]:mb-1"
          >
            <CommandEmpty>No matches found.</CommandEmpty>
            {shown.map((option) => {
              const active = selected.includes(option.value);
              const disabled = multiple && !active && selected.length >= max;
              return (
                <CommandItem
                  key={option.key}
                  value={option.value}
                  disabled={disabled}
                  aria-selected={active}
                  onSelect={() => choose(option.value)}
                  className={cn(
                    active &&
                      "bg-accent text-accent-foreground data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
                  )}
                >
                  <span>{option.label}</span>
                  {active && (
                    <Check
                      className="ml-auto size-4 text-primary"
                      aria-hidden="true"
                    />
                  )}
                </CommandItem>
              );
            })}
          </CommandList>
          {multiple && (
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {selected.length
                ? `${label}: ${selectedOptions.map((item) => item.label).join(", ")} selected`
                : `No ${label.toLowerCase()} selected`}
            </span>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
