"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/controls";
import { FormField } from "@/components/ui/form-field";
import { Badge } from "@/components/ui/badge";
import { EntityListToolbar } from "@/components/entity-list-toolbar";
import {
  ActiveFilterChips,
  EntityListPagination,
  SortableHeader,
} from "@/components/entity-list-controls";
import { WorkspaceShell } from "@/components/workspace-shell";
import type { EntityListConfig } from "../entity-list-state";
import { useDebouncedValue } from "../use-debounced-value";
import { useEntityListState } from "../use-entity-list-state";

type EventItem = {
  _id: string;
  eventId: string;
  eventName: string;
  schemaVersion: number;
  source: "FRONTEND" | "BACKEND";
  actorId: string;
  actorName?: string;
  actorHref?: string;
  entityType?: string;
  entityId?: string;
  entityName?: string;
  entityHref?: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
  receivedAt: string;
};
type EventResponse = {
  data: EventItem[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
};
type Filters = Record<string, string>;
const emptyFilters: Filters = {
  eventName: "",
  source: "",
  actorId: "",
  entityType: "",
  from: "",
  to: "",
};
const eventNames = [
  "task.created",
  "task.updated",
  "task.reassigned",
  "task.submitted",
  "task.approved",
  "task.rejected",
  "task.reopened",
  "task.cancelled",
  "task.deleted",
  "comment.created",
  "comment.updated",
  "task.viewed",
  "task.searched",
  "task.filtered",
];
const eventColumns = [
  "Event",
  "Source",
  "Actor",
  "Entity",
  "Occurred date",
  "Details",
] as const;
const defaultEventColumns = [
  "Event",
  "Source",
  "Actor",
  "Entity",
  "Occurred date",
  "Details",
] as const;
const eventConfig: EntityListConfig = {
  availableColumns: eventColumns,
  mandatoryColumn: "Event",
  filterKeys: ["eventName", "source", "actorId", "entityType", "from", "to"],
  sortKeys: ["occurredAt", "eventName", "source", "actorId"],
  defaultSort: "occurredAt",
  defaultDirection: "desc",
};

export default function EventsPage() {
  const [list, setList, listReady] = useEntityListState(
    "workboard-events-list-v1",
    eventConfig,
  );
  const debouncedSearch = useDebouncedValue(list.search);
  const [role, setRole] = useState<string | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [meta, setMeta] = useState<EventResponse["meta"]>({
    page: 1,
    pageSize: 20,
    totalItems: 0,
    totalPages: 0,
  });
  const [filterDraft, setFilterDraft] = useState<Filters>(emptyFilters);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          location.assign("/login");
          return null;
        }
        if (!response.ok) throw new Error("Unable to verify your account.");
        return response.json() as Promise<{ role: string }>;
      })
      .then((user) => {
        if (alive && user) setRole(user.role);
      })
      .catch((cause: unknown) => {
        if (alive)
          setError(
            cause instanceof Error ? cause.message : "Unable to load events.",
          );
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (role !== "ADMIN" || !listReady) return;
    if (debouncedSearch.trim() !== list.search.trim()) {
      setLoading(true);
      return;
    }
    let alive = true;
    const params = new URLSearchParams({
      page: String(list.page),
      pageSize: String(list.pageSize),
      sort: list.sort,
      direction: list.direction,
    });
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    for (const [key, value] of Object.entries(list.filters)) {
      if (!value) continue;
      params.set(
        key,
        key === "from" || key === "to" ? new Date(value).toISOString() : value,
      );
    }
    setLoading(true);
    setError("");
    fetch(`/api/events?${params}`)
      .then(async (response) => {
        if (response.status === 401) {
          location.assign("/login");
          return null;
        }
        if (response.status === 403) {
          setRole("FORBIDDEN");
          return null;
        }
        const body = (await response.json()) as EventResponse & {
          message?: string;
        };
        if (!response.ok)
          throw new Error(body.message ?? "Unable to load events.");
        return body;
      })
      .then((response) => {
        if (alive && response) {
          setEvents(response.data);
          setMeta(response.meta);
        }
      })
      .catch((cause: unknown) => {
        if (alive)
          setError(
            cause instanceof Error ? cause.message : "Unable to load events.",
          );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    debouncedSearch,
    list.direction,
    list.filters,
    list.page,
    list.pageSize,
    list.search,
    list.sort,
    listReady,
    role,
  ]);

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      filterDraft.actorId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        filterDraft.actorId,
      )
    ) {
      setFilterError(
        "Enter a complete actor ID, or use search for partial IDs.",
      );
      return false;
    }
    if (
      filterDraft.from &&
      filterDraft.to &&
      new Date(filterDraft.from) > new Date(filterDraft.to)
    ) {
      setFilterError("The start date must be on or before the end date.");
      return false;
    }
    setFilterError("");
    setList((current) => ({
      ...current,
      page: 1,
      filters: Object.fromEntries(
        Object.entries(filterDraft).filter(([, value]) => value),
      ),
    }));
    return true;
  }

  function changeSort(field: string) {
    setList((current) => ({
      ...current,
      page: 1,
      direction:
        current.sort === field
          ? current.direction === "asc"
            ? "desc"
            : "asc"
          : "asc",
      sort: field,
    }));
  }

  const filterItems = Object.entries(list.filters).map(([key, value]) => ({
    key,
    label: `${({ eventName: "Event", source: "Source", actorId: "Actor", entityType: "Entity type", from: "From", to: "To" } as Record<string, string>)[key] ?? key}: ${key === "eventName" ? value : key === "source" ? value : value}`,
  }));
  if (loading && role === null)
    return (
      <WorkspaceShell section="events" breadcrumb="Events">
        <section
          className="mx-auto max-w-[1500px] px-5 py-10 text-center text-sm text-muted-foreground"
          role="status"
        >
          Loading events…
        </section>
      </WorkspaceShell>
    );
  if (role === null && error)
    return (
      <WorkspaceShell section="events" breadcrumb="Events">
        <section className="mx-auto max-w-[1500px] px-5 py-10">
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-card p-4 text-sm text-destructive"
          >
            {error}
          </p>
        </section>
      </WorkspaceShell>
    );
  if (role === "FORBIDDEN" || (role && role !== "ADMIN"))
    return (
      <WorkspaceShell section="events" breadcrumb="Events">
        <section className="mx-auto max-w-[1500px] px-5 py-10">
          <h1 className="text-page-title font-semibold">Events</h1>
          <p className="mt-4 text-sm text-muted-foreground" role="alert">
            You do not have permission to view company events.
          </p>
          <Button
            className="mt-5"
            variant="outline"
            onClick={() => location.assign("/tasks")}
          >
            Back to tasks
          </Button>
        </section>
      </WorkspaceShell>
    );

  return (
    <WorkspaceShell section="events" breadcrumb="Events">
      <section className="mx-auto max-w-[1500px] px-5 py-7 md:px-10 md:py-10">
        <div className="flex min-h-10 flex-wrap items-start justify-between gap-5">
          <h1 className="text-page-title font-semibold tracking-[-0.035em]">
            Events
          </h1>
        </div>
        <EntityListToolbar
          entityLabel="Events"
          search={list.search}
          onSearchChange={(search) =>
            setList((current) => ({ ...current, search, page: 1 }))
          }
          filters={
            <>
              <FormField id="event-name-filter" label="Event name / type">
                <Select
                  value={filterDraft.eventName || "all"}
                  onValueChange={(eventName) =>
                    setFilterDraft((current) => ({
                      ...current,
                      eventName: eventName === "all" ? "" : eventName,
                    }))
                  }
                >
                  <SelectTrigger id="event-name-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All events</SelectItem>
                    {eventNames.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              {list.columns.includes("Source") && (
                <FormField id="event-source-filter" label="Source">
                  <Select
                    value={filterDraft.source || "all"}
                    onValueChange={(source) =>
                      setFilterDraft((current) => ({
                        ...current,
                        source: source === "all" ? "" : source,
                      }))
                    }
                  >
                    <SelectTrigger id="event-source-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All sources</SelectItem>
                      <SelectItem value="FRONTEND">Frontend</SelectItem>
                      <SelectItem value="BACKEND">Backend</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              )}
              {list.columns.includes("Actor") && (
                <FormField id="event-actor-filter" label="Actor ID">
                  <Input
                    id="event-actor-filter"
                    value={filterDraft.actorId ?? ""}
                    onChange={(event) =>
                      setFilterDraft((current) => ({
                        ...current,
                        actorId: event.target.value,
                      }))
                    }
                  />
                </FormField>
              )}
              {list.columns.includes("Entity") && (
                <FormField id="event-entity-type-filter" label="Entity type">
                  <Select
                    value={filterDraft.entityType || "all"}
                    onValueChange={(entityType) =>
                      setFilterDraft((current) => ({
                        ...current,
                        entityType: entityType === "all" ? "" : entityType,
                      }))
                    }
                  >
                    <SelectTrigger id="event-entity-type-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All entities</SelectItem>
                      <SelectItem value="TASK">Task</SelectItem>
                      <SelectItem value="COMMENT">Comment</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              )}
              {list.columns.includes("Occurred date") && (
                <>
                  <FormField id="event-from-filter" label="From">
                    <Input
                      id="event-from-filter"
                      type="datetime-local"
                      value={filterDraft.from ?? ""}
                      onChange={(event) =>
                        setFilterDraft((current) => ({
                          ...current,
                          from: event.target.value,
                        }))
                      }
                    />
                  </FormField>
                  <FormField id="event-to-filter" label="To">
                    <Input
                      id="event-to-filter"
                      type="datetime-local"
                      value={filterDraft.to ?? ""}
                      onChange={(event) =>
                        setFilterDraft((current) => ({
                          ...current,
                          to: event.target.value,
                        }))
                      }
                    />
                  </FormField>
                </>
              )}
              {filterError && (
                <p
                  className="text-sm text-destructive sm:col-span-2"
                  role="alert"
                >
                  {filterError}
                </p>
              )}
            </>
          }
          filterCount={filterItems.length}
          onFilterOpen={() => {
            setFilterDraft({ ...emptyFilters, ...list.filters });
            setFilterError("");
          }}
          onApplyFilters={applyFilters}
          onClearFilters={() => {
            setFilterDraft(emptyFilters);
            setFilterError("");
            setList((current) => ({ ...current, page: 1, filters: {} }));
          }}
          columns={eventColumns}
          visibleColumns={list.columns}
          defaultColumns={defaultEventColumns}
          mandatoryColumn="Event"
          onApplyColumns={(columns) =>
            setList((current) => ({ ...current, columns }))
          }
        />
        <ActiveFilterChips
          items={filterItems}
          onRemove={(key) =>
            setList((current) => {
              const filters = { ...current.filters };
              delete filters[key];
              return { ...current, page: 1, filters };
            })
          }
        />
        {error && (
          <p
            className="mt-4 rounded-lg border border-destructive/30 bg-card p-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        )}
        {loading ? (
          <div
            className="mt-4 rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground"
            role="status"
          >
            Loading events…
          </div>
        ) : events.length === 0 ? (
          <div className="mt-4 rounded-xl border border-border bg-card px-6 py-12 text-center">
            <h2 className="text-base font-semibold">
              {list.search || filterItems.length
                ? "No events found"
                : "No events yet"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {list.search || filterItems.length
                ? "Try another search or clear your filters."
                : "Product activity will appear here as Workboard is used."}
            </p>
          </div>
        ) : (
          <section aria-label="Event results" className="mt-4">
            <div
              tabIndex={0}
              role="region"
              aria-label="Event results. Scroll vertically and horizontally to view all rows and columns."
              aria-busy={loading}
              className="max-h-[calc(100dvh-23rem)] overscroll-contain overflow-x-auto overflow-y-auto rounded-xl border border-border bg-card focus-visible:border-ring md:max-h-[calc(100dvh-24rem)]"
            >
              <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                <thead className="bg-secondary/65 text-xs font-semibold text-muted-foreground">
                  <tr className="border-b border-border">
                    <SortableHeader
                      label="Event"
                      field="eventName"
                      sort={list.sort}
                      direction={list.direction}
                      onSort={changeSort}
                    />
                    {list.columns.includes("Source") && (
                      <SortableHeader
                        label="Source"
                        field="source"
                        sort={list.sort}
                        direction={list.direction}
                        onSort={changeSort}
                      />
                    )}
                    {list.columns.includes("Actor") && (
                      <SortableHeader
                        label="Actor"
                        field="actorId"
                        sort={list.sort}
                        direction={list.direction}
                        onSort={changeSort}
                      />
                    )}
                    {list.columns.includes("Entity") && (
                      <th
                        scope="col"
                        className="sticky top-0 z-20 h-11 bg-secondary px-4 font-semibold"
                      >
                        Entity
                      </th>
                    )}
                    {list.columns.includes("Occurred date") && (
                      <SortableHeader
                        label="Occurred"
                        field="occurredAt"
                        sort={list.sort}
                        direction={list.direction}
                        onSort={changeSort}
                      />
                    )}
                    {list.columns.includes("Details") && (
                      <th
                        scope="col"
                        className="relative h-11 w-px whitespace-nowrap px-4 text-right font-semibold sticky right-0 top-0 z-30 bg-secondary before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-['']"
                      >
                        <span className="sr-only">Details</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {events.map((item) => (
                    <tr
                      key={item.eventId}
                      className="group border-b border-border/80 transition-colors last:border-0 hover:bg-secondary/45"
                    >
                      <td className="h-[54px] max-w-64 px-4 py-2 text-sm">
                        <Button
                          variant="link"
                          className="h-auto min-h-0 justify-start text-left font-semibold text-foreground"
                          aria-haspopup="dialog"
                          onClick={() => setSelectedEvent(item)}
                        >
                          <Badge variant="secondary">{item.eventName}</Badge>
                        </Button>
                      </td>
                      {list.columns.includes("Source") && (
                        <td className="h-[54px] px-4 py-2">
                          <Badge
                            variant={
                              item.source === "BACKEND" ? "review" : "progress"
                            }
                          >
                            {item.source}
                          </Badge>
                        </td>
                      )}
                      {list.columns.includes("Actor") && (
                        <td className="h-[54px] px-4 py-2 text-sm">
                          {item.actorHref && item.actorName ? (
                            <Link
                              className="font-medium text-status-progress underline underline-offset-4 hover:text-status-progress focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              href={item.actorHref}
                            >
                              {item.actorName}
                            </Link>
                          ) : (
                            (item.actorName ?? "Unavailable employee")
                          )}
                        </td>
                      )}
                      {list.columns.includes("Entity") && (
                        <td className="h-[54px] px-4 py-2 text-sm">
                          {item.entityHref && item.entityName ? (
                            <Link
                              className="font-medium text-status-progress underline underline-offset-4 hover:text-status-progress focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              href={item.entityHref}
                            >
                              {item.entityType === "COMMENT"
                                ? `Comment on ${item.entityName}`
                                : item.entityName}
                            </Link>
                          ) : item.entityType ? (
                            item.entityType === "COMMENT" ? (
                              "Unavailable task discussion"
                            ) : (
                              "Unavailable task"
                            )
                          ) : (
                            "—"
                          )}
                        </td>
                      )}
                      {list.columns.includes("Occurred date") && (
                        <td className="h-[54px] px-4 py-2 text-sm">
                          <time dateTime={item.occurredAt}>
                            {new Date(item.occurredAt).toLocaleString()}
                          </time>
                        </td>
                      )}
                      {list.columns.includes("Details") && (
                        <td className="relative h-[54px] w-px whitespace-nowrap px-4 py-2 text-right sticky right-0 z-10 bg-card before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-[''] group-hover:bg-secondary">
                          <div className="flex justify-end">
                            <Button
                              size="icon-sm"
                              variant="outline"
                              className="border-status-progress/30 bg-status-progress-bg text-status-progress hover:bg-status-progress-bg hover:text-status-progress"
                              aria-haspopup="dialog"
                              aria-label={`View details for ${item.eventName}`}
                              title="View event details"
                              onClick={() => setSelectedEvent(item)}
                            >
                              <Eye className="size-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <EntityListPagination
          page={meta.page}
          pageSize={meta.pageSize}
          totalItems={meta.totalItems}
          shown={events.length}
          itemLabel="events"
          loading={loading}
          onPage={(page) => setList((current) => ({ ...current, page }))}
          onPageSize={(pageSize) =>
            setList((current) => ({ ...current, page: 1, pageSize }))
          }
        />
        <Dialog
          open={selectedEvent !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedEvent(null);
          }}
        >
          {selectedEvent && (
            <DialogContent className="sm:max-w-[640px]">
              <DialogHeader>
                <DialogTitle>Event details</DialogTitle>
                <DialogDescription>
                  Captured details for {selectedEvent.eventName}.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-5">
                <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      Event
                    </p>
                    <Badge className="mt-1" variant="secondary">
                      {selectedEvent.eventName}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Source
                    </p>
                    <Badge
                      className="mt-1"
                      variant={
                        selectedEvent.source === "BACKEND"
                          ? "review"
                          : "progress"
                      }
                    >
                      {selectedEvent.source}
                    </Badge>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      Event ID
                    </p>
                    <p className="mt-1 break-all font-mono text-xs">
                      {selectedEvent.eventId}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      Actor
                    </p>
                    <p className="mt-1 text-sm">
                      {selectedEvent.actorHref && selectedEvent.actorName ? (
                        <Link
                          className="font-medium text-status-progress underline underline-offset-4 hover:text-status-progress focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          href={selectedEvent.actorHref}
                        >
                          {selectedEvent.actorName}
                        </Link>
                      ) : (
                        (selectedEvent.actorName ?? "Unavailable employee")
                      )}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      Actor ID
                    </p>
                    <p className="mt-1 break-all font-mono text-xs">
                      {selectedEvent.actorId}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      Entity name
                    </p>
                    <p className="mt-1 text-sm">
                      {selectedEvent.entityHref && selectedEvent.entityName ? (
                        <Link
                          className="font-medium text-status-progress underline underline-offset-4 hover:text-status-progress focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          href={selectedEvent.entityHref}
                        >
                          {selectedEvent.entityType === "COMMENT"
                            ? `Comment on ${selectedEvent.entityName}`
                            : selectedEvent.entityName}
                        </Link>
                      ) : selectedEvent.entityType ? (
                        selectedEvent.entityType === "COMMENT" ? (
                          "Unavailable task discussion"
                        ) : (
                          "Unavailable task"
                        )
                      ) : (
                        "—"
                      )}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      Entity ID
                    </p>
                    <p className="mt-1 break-all font-mono text-xs">
                      {selectedEvent.entityType && selectedEvent.entityId
                        ? `${selectedEvent.entityType} · ${selectedEvent.entityId}`
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Schema version
                    </p>
                    <p className="mt-1 text-sm">
                      {selectedEvent.schemaVersion}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Occurred
                    </p>
                    <time
                      className="mt-1 block text-sm"
                      dateTime={selectedEvent.occurredAt}
                    >
                      {new Date(selectedEvent.occurredAt).toLocaleString()}
                    </time>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      Received
                    </p>
                    <time
                      className="mt-1 block text-sm"
                      dateTime={selectedEvent.receivedAt}
                    >
                      {new Date(selectedEvent.receivedAt).toLocaleString()}
                    </time>
                  </div>
                </div>
                <section aria-labelledby="event-metadata-heading">
                  <h3
                    id="event-metadata-heading"
                    className="mb-2 text-sm font-semibold"
                  >
                    Metadata
                  </h3>
                  <pre className="max-h-[35dvh] overflow-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all">
                    {JSON.stringify(selectedEvent.metadata, null, 2)}
                  </pre>
                </section>
              </div>
              <DialogFooter className="border-t border-border pt-4">
                <DialogClose asChild>
                  <Button variant="outline">Close</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          )}
        </Dialog>
      </section>
    </WorkspaceShell>
  );
}
