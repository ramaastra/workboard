"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Columns3, ListFilter, Search, X } from "lucide-react";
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
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { Task } from "./mock-data";
import { serializeListState, taskListReturnStorageKey } from "./list-state-url";

export const views = [
  "All tasks",
  "Assigned to me",
  "Created by me",
  "Awaiting review",
];
export const columns = [
  "Status",
  "Priority",
  "Assignee",
  "Creator",
  "Categories",
  "Due date",
  "Created date",
];
const defaultColumns = columns.filter((column) => column !== "Created date");
const choices = {
  title: [],
  creator: ["Maya Chen", "Alex Morgan", "Jordan Lee", "Sam Rivera"],
  dueFrom: [],
  dueTo: [],
  createdFrom: [],
  createdTo: [],
  status: ["To do", "In progress", "In review", "Done", "Cancelled", "Overdue"],
  priority: ["Low", "Medium", "High"],
  assignee: ["Maya Chen", "Alex Morgan", "Jordan Lee", "Sam Rivera"],
  category: [] as string[],
  due: [],
} as const;
type Field = keyof typeof choices;
export type Condition = { field: Field; operator: string; values: string[] };
export type ListState = {
  view: string;
  search: string;
  filters: Condition[];
  sort: string;
  direction: "asc" | "desc" | "default";
  size: number;
  page: number;
  visible: string[];
};
const defaults: ListState = {
  view: views[0],
  search: "",
  filters: [],
  sort: "default",
  direction: "default",
  size: 20,
  page: 1,
  visible: defaultColumns,
};
const preferencesKey = "workboard-list-preferences-v2";
const legacyPreferencesKey = "workboard-list-preferences";
const labels: Record<Field, string> = {
  title: "Task title",
  creator: "Creator",
  dueFrom: "Due from",
  dueTo: "Due to",
  createdFrom: "Created from",
  createdTo: "Created to",
  status: "Status",
  priority: "Priority",
  assignee: "Assignee",
  category: "Categories",
  due: "Due date",
};

function validFilters(raw: unknown): Condition[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((value) => {
    if (
      !value ||
      typeof value !== "object" ||
      !Object.hasOwn(choices, value.field) ||
      seen.has(value.field) ||
      !Array.isArray(value.values)
    )
      return [];
    const field = value.field as Field;
    const operator =
      field === "due" && ["on", "before", "after"].includes(value.operator)
        ? value.operator
        : "is";
    const values = value.values.filter(
      (item: unknown): item is string =>
        typeof item === "string" &&
        (field === "title"
          ? item.trim().length > 0 && item.length <= 150
          : ["due", "dueFrom", "dueTo", "createdFrom", "createdTo"].includes(
                field,
              )
            ? /^\d{4}-\d{2}-\d{2}$/.test(item)
            : field === "category"
              ? item.trim().length > 0 && item.length <= 100
              : (choices[field] as readonly string[]).includes(item)),
    );
    if (!values.length) return [];
    seen.add(field);
    return [
      {
        field,
        operator,
        values: [
          "title",
          "due",
          "dueFrom",
          "dueTo",
          "createdFrom",
          "createdTo",
        ].includes(field)
          ? values.slice(0, 1)
          : [...new Set(values)],
      },
    ];
  });
}

function parseJSON(value: string | null): unknown {
  try {
    return JSON.parse(value || "null");
  } catch {
    return null;
  }
}

function readState(readUrlState = true): ListState {
  let saved: Partial<ListState> = {};
  try {
    const current = localStorage.getItem(preferencesKey);
    const parsed = JSON.parse(
      current || localStorage.getItem(legacyPreferencesKey) || "{}",
    );
    saved = parsed && typeof parsed === "object" ? parsed : {};
    // Older versions automatically persisted prototype defaults. Treat those
    // values as unselected; preferences written under v2 are user choices.
    if (!current) {
      delete saved.sort;
      delete saved.direction;
      delete saved.size;
    }
  } catch {
    /* Ignore invalid saved preferences. */
  }
  const params = new URLSearchParams(readUrlState ? location.search : "");
  const view = params.has("view") ? params.get("view") : saved.view;
  const sort = params.has("sort") ? params.get("sort") : saved.sort;
  const direction = params.has("direction")
    ? params.get("direction")
    : saved.direction;
  const size = Number(params.has("size") ? params.get("size") : saved.size);
  const page = Number(params.has("page") ? params.get("page") : 1);
  return {
    view: views.includes(view || "") ? view! : defaults.view,
    search: params.get("search") || "",
    filters: validFilters(
      params.has("filters") ? parseJSON(params.get("filters")) : saved.filters,
    ),
    sort: [
      "default",
      "title",
      "status",
      "priority",
      "assignee",
      "creator",
      "due",
      "created",
    ].includes(sort || "")
      ? sort!
      : "default",
    direction: ["asc", "desc", "default"].includes(direction || "")
      ? (direction as ListState["direction"])
      : "default",
    size: [10, 20, 50].includes(size) ? size : 20,
    page: Number.isInteger(page) && page > 0 ? Math.min(page, 10000) : 1,
    visible: Array.isArray(saved.visible)
      ? columns.filter((column) => saved.visible!.includes(column))
      : defaultColumns,
  };
}

export function useListState() {
  const router = useRouter();
  const pathname = usePathname();
  const isListRoute = pathname === "/tasks";
  const [state, setState] = useState<ListState>(defaults);
  const [ready, setReady] = useState(false);
  const [syncedPath, setSyncedPath] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setState(readState(location.pathname === "/tasks"));
      setSyncedPath(pathname);
      setReady(true);
    }, 0);
    const pop = () => {
      if (location.pathname === "/tasks") setState(readState(true));
    };
    window.addEventListener("popstate", pop);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", pop);
    };
  }, [pathname]);
  useEffect(() => {
    if (!ready || syncedPath !== pathname) return;
    const saved: Partial<ListState> = { ...state };
    delete saved.search;
    delete saved.page;
    try {
      localStorage.setItem(preferencesKey, JSON.stringify(saved));
    } catch {
      /* Storage is optional. */
    }
    if (!isListRoute) {
      if (location.search) router.replace(pathname, { scroll: false });
      return;
    }
    const query = serializeListState(state, location.search);
    const target = `${pathname}${query ? `?${query}` : ""}`;
    const current = `${location.pathname}${location.search}`;
    try {
      sessionStorage.setItem(taskListReturnStorageKey, target);
    } catch {
      /* Session storage is optional. */
    }
    if (target !== current) router.replace(target, { scroll: false });
  }, [state, ready, syncedPath, pathname, router, isListRoute]);
  return [state, setState, ready] as const;
}

export function isOverdue(task: Task) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return (
    !!task.due &&
    task.due < today &&
    !["Done", "Cancelled"].includes(task.status)
  );
}

export function matches(task: Task, filters: Condition[]) {
  return filters.every(({ field, operator, values }) => {
    if (field === "status")
      return values.some((value) =>
        value === "Overdue" ? isOverdue(task) : task.status === value,
      );
    if (field === "due")
      return (
        !!task.due &&
        (operator === "before"
          ? task.due < values[0]
          : operator === "after"
            ? task.due > values[0]
            : task.due === values[0])
      );
    if (field === "title")
      return task.title.toLowerCase().includes(values[0].toLowerCase());
    if (field === "dueFrom") return !!task.due && task.due >= values[0];
    if (field === "dueTo") return !!task.due && task.due <= values[0];
    if (field === "createdFrom")
      return !!task.created && task.created >= values[0];
    if (field === "createdTo")
      return !!task.created && task.created <= values[0];
    if (field === "category")
      return task.categories.some((category) => values.includes(category));
    return values.includes(task[field]);
  });
}

export function TaskControls({
  state,
  setState,
  categoryChoices,
}: {
  state: ListState;
  setState: React.Dispatch<React.SetStateAction<ListState>>;
  categoryChoices: string[];
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState<Condition[]>([]);
  const [columnDraft, setColumnDraft] = useState<string[]>([]);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const value = (field: Field) =>
    filterDraft.find((condition) => condition.field === field)?.values || [];
  const setValue = (field: Field, values: string[]) =>
    setFilterDraft((current) => [
      ...current.filter((condition) => condition.field !== field),
      ...(values.length ? [{ field, operator: "is", values }] : []),
    ]);
  const updateDate = (field: Field, date: string) =>
    setValue(field, date ? [date] : []);
  const has = (column: string) => state.visible.includes(column);
  const dueRangeInvalid =
    !!value("dueFrom")[0] &&
    !!value("dueTo")[0] &&
    value("dueFrom")[0] > value("dueTo")[0];
  const createdRangeInvalid =
    !!value("createdFrom")[0] &&
    !!value("createdTo")[0] &&
    value("createdFrom")[0] > value("createdTo")[0];
  const invalidRange = dueRangeInvalid || createdRangeInvalid;

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex h-10 min-w-52 flex-1 items-center gap-2.5 rounded-lg border border-input bg-card px-3 text-muted-foreground transition-colors focus-within:border-ring">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <Input
            aria-label="Search tasks"
            placeholder="Search tasks..."
            className="h-full border-0 bg-transparent p-0 shadow-none ring-0 hover:border-0 focus-visible:border-0"
            value={state.search}
            onChange={(event) =>
              setState((current) => ({
                ...current,
                search: event.target.value,
              }))
            }
          />
        </label>

        <Dialog
          open={filtersOpen}
          onOpenChange={(next) => {
            if (next)
              setFilterDraft(
                state.filters.map((condition) => ({
                  ...condition,
                  values: [...condition.values],
                })),
              );
            setFiltersOpen(next);
          }}
        >
          <DialogTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              aria-label={`Filters${state.filters.length ? `, ${state.filters.length} active` : ""}`}
              title="Filters"
              className="relative border-input"
            >
              <ListFilter className="size-[18px]" aria-hidden="true" />
              {state.filters.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 -top-1.5 grid size-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] leading-none text-primary-foreground"
                >
                  {state.filters.length}
                </span>
              )}
            </Button>
          </DialogTrigger>
          <DialogContent className="w-[720px] max-w-[calc(100vw-2rem)] overflow-x-hidden">
            <DialogHeader className="border-b border-border pb-3">
              <DialogTitle>Filters</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="filter-title" label="Task title">
                <Input
                  id="filter-title"
                  value={value("title")[0] || ""}
                  maxLength={150}
                  onChange={(event) =>
                    setValue(
                      "title",
                      event.target.value ? [event.target.value] : [],
                    )
                  }
                  placeholder="Contains..."
                />
              </FormField>
              {has("Status") && (
                <FilterMultiField
                  id="filter-status"
                  label="Status"
                  choices={[...choices.status]}
                  selected={value("status")}
                  onChange={(selected) => setValue("status", selected)}
                />
              )}
              {has("Priority") && (
                <FilterMultiField
                  id="filter-priority"
                  label="Priority"
                  choices={[...choices.priority]}
                  selected={value("priority")}
                  onChange={(selected) => setValue("priority", selected)}
                />
              )}
              {has("Assignee") && (
                <FilterMultiField
                  id="filter-assignee"
                  label="Assignee"
                  choices={[...choices.assignee]}
                  selected={value("assignee")}
                  onChange={(selected) => setValue("assignee", selected)}
                />
              )}
              {has("Creator") && (
                <FilterMultiField
                  id="filter-creator"
                  label="Creator"
                  choices={[...choices.creator]}
                  selected={value("creator")}
                  onChange={(selected) => setValue("creator", selected)}
                />
              )}
              {has("Categories") && (
                <FilterMultiField
                  id="filter-categories"
                  label="Categories"
                  choices={categoryChoices}
                  selected={value("category")}
                  onChange={(selected) => setValue("category", selected)}
                />
              )}
              {has("Due date") && (
                <fieldset className="grid gap-2 sm:col-span-2">
                  <legend className="mb-2 text-label font-semibold">
                    Due date
                  </legend>
                  <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4">
                    <DatePicker
                      id="due-from"
                      label="Due date from"
                      value={value("dueFrom")[0] || ""}
                      describedBy={
                        dueRangeInvalid ? "due-date-range-error" : undefined
                      }
                      invalid={dueRangeInvalid}
                      onChange={(date) => updateDate("dueFrom", date)}
                    />
                    <span
                      aria-hidden="true"
                      className="justify-self-center text-muted-foreground"
                    >
                      -
                    </span>
                    <DatePicker
                      id="due-to"
                      label="Due date to"
                      value={value("dueTo")[0] || ""}
                      describedBy={
                        dueRangeInvalid ? "due-date-range-error" : undefined
                      }
                      invalid={dueRangeInvalid}
                      onChange={(date) => updateDate("dueTo", date)}
                    />
                  </div>
                  {dueRangeInvalid && (
                    <p
                      id="due-date-range-error"
                      className="text-sm text-destructive"
                      role="alert"
                    >
                      The start date must be on or before the end date.
                    </p>
                  )}
                </fieldset>
              )}
              {has("Created date") && (
                <fieldset className="grid gap-2 sm:col-span-2">
                  <legend className="mb-2 text-label font-semibold">
                    Created date
                  </legend>
                  <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-4">
                    <DatePicker
                      id="created-from"
                      label="Created date from"
                      value={value("createdFrom")[0] || ""}
                      describedBy={
                        createdRangeInvalid
                          ? "created-date-range-error"
                          : undefined
                      }
                      invalid={createdRangeInvalid}
                      onChange={(date) => updateDate("createdFrom", date)}
                    />
                    <span
                      aria-hidden="true"
                      className="justify-self-center text-muted-foreground"
                    >
                      -
                    </span>
                    <DatePicker
                      id="created-to"
                      label="Created date to"
                      value={value("createdTo")[0] || ""}
                      describedBy={
                        createdRangeInvalid
                          ? "created-date-range-error"
                          : undefined
                      }
                      invalid={createdRangeInvalid}
                      onChange={(date) => updateDate("createdTo", date)}
                    />
                  </div>
                  {createdRangeInvalid && (
                    <p
                      id="created-date-range-error"
                      className="text-sm text-destructive"
                      role="alert"
                    >
                      The start date must be on or before the end date.
                    </p>
                  )}
                </fieldset>
              )}
              {filterDraft.some((condition) => condition.field === "due") && (
                <p className="text-sm text-muted-foreground sm:col-span-2">
                  A saved exact due date condition remains active. Remove its
                  chip to clear it.
                </p>
              )}
            </div>
            <DialogFooter className="border-t border-border pt-4 sm:justify-between">
              <Button
                variant="ghost"
                className="sm:mr-auto"
                onClick={() => setFilterDraft([])}
              >
                Clear all
              </Button>
              <div className="flex justify-end gap-2">
                <DialogClose asChild>
                  <Button>Cancel</Button>
                </DialogClose>
                <Button
                  variant="primary"
                  disabled={invalidRange}
                  onClick={() => {
                    setState((current) => ({
                      ...current,
                      filters: validFilters(filterDraft),
                    }));
                    setFiltersOpen(false);
                  }}
                >
                  Apply filters
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={columnsOpen}
          onOpenChange={(next) => {
            if (next) setColumnDraft([...state.visible]);
            setColumnsOpen(next);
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
              <div className="flex min-h-10 items-center gap-2.5 text-sm">
                <Checkbox
                  id="column-task"
                  checked
                  disabled
                  aria-describedby="task-column-help"
                />
                Task{" "}
                <span id="task-column-help" className="sr-only">
                  This column cannot be hidden.
                </span>
              </div>
              {columns.map((column) => {
                const id = `column-${column.toLowerCase().replaceAll(" ", "-")}`;
                return (
                  <label
                    key={column}
                    htmlFor={id}
                    className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm"
                  >
                    <Checkbox
                      id={id}
                      checked={columnDraft.includes(column)}
                      onCheckedChange={(checked) =>
                        setColumnDraft((visible) =>
                          checked
                            ? [...visible, column]
                            : visible.filter((value) => value !== column),
                        )
                      }
                    />
                    {column}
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
                    setState((current) => ({
                      ...current,
                      visible: [...columnDraft],
                    }));
                    setColumnsOpen(false);
                  }}
                >
                  Apply changes
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {state.filters.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Applied filters">
          {state.filters.map((condition) => (
            <button
              key={condition.field}
              type="button"
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border bg-accent px-2.5 text-xs font-medium text-accent-foreground transition-colors hover:bg-accent/70 focus-visible:border-ring"
              onClick={() =>
                setState((current) => ({
                  ...current,
                  filters: current.filters.filter(
                    (filter) => filter.field !== condition.field,
                  ),
                }))
              }
              aria-label={`Remove ${labels[condition.field]} filter`}
            >
              {labels[condition.field]}{" "}
              {condition.operator === "is" ? ":" : condition.operator}{" "}
              {condition.values.join(", ")}
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FilterMultiField({
  id,
  label,
  choices: options,
  selected,
  onChange,
}: {
  id: string;
  label: string;
  choices: string[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  return (
    <FormField id={id} label={label}>
      <SearchableSelect
        id={id}
        label={label}
        options={options}
        value={selected}
        multiple
        max={options.length}
        onChange={(next) => onChange(next as string[])}
      />
    </FormField>
  );
}
