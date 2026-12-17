"use client";

import { Fragment, FormEvent, useEffect, useState } from "react";
import { Button, Input } from "@/components/ui/controls";

type EventItem = {
  _id: string;
  eventId: string;
  eventName: string;
  source: "FRONTEND" | "BACKEND";
  actorId: string;
  entityType?: string;
  entityId?: string;
  metadata: Record<string, unknown>;
  occurredAt: string;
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
type Filters = {
  eventName: string;
  source: string;
  actorId: string;
  entityType: string;
  entityId: string;
  from: string;
  to: string;
};
const emptyFilters: Filters = {
  eventName: "",
  source: "",
  actorId: "",
  entityType: "",
  entityId: "",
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

export default function EventsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [meta, setMeta] = useState<EventResponse["meta"]>({
    page: 1,
    pageSize: 20,
    totalItems: 0,
    totalPages: 0,
  });
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          location.assign("/login");
          return null;
        }
        if (!response.ok) throw new Error("Unable to verify your account.");
        return response.json();
      })
      .then((user) => {
        if (!cancelled && user) setRole(user.role);
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(
            reason instanceof Error ? reason.message : "Unable to load events.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (role !== "ADMIN") return;
    let cancelled = false;
    const params = new URLSearchParams({
      page: String(meta.page),
      pageSize: "20",
    });
    for (const [key, value] of Object.entries(applied))
      if (value) params.set(key, value);
    setLoading(true);
    setError("");
    fetch(`/api/events?${params.toString()}`)
      .then(async (response) => {
        if (response.status === 401) {
          location.assign("/login");
          return null;
        }
        if (response.status === 403) {
          setRole("FORBIDDEN");
          return null;
        }
        if (!response.ok) throw new Error("Unable to load events.");
        return (await response.json()) as EventResponse;
      })
      .then((response) => {
        if (!cancelled && response) {
          setEvents(response.data);
          setMeta(response.meta);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled)
          setError(
            reason instanceof Error ? reason.message : "Unable to load events.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [role, applied, meta.page]);

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    setMeta((current) => ({ ...current, page: 1 }));
    setApplied({
      ...filters,
      from: filters.from ? new Date(filters.from).toISOString() : "",
      to: filters.to ? new Date(filters.to).toISOString() : "",
    });
  }

  if (loading && role === null)
    return (
      <main className="mx-auto max-w-6xl px-6 py-10" role="status">
        Loading events…
      </main>
    );
  if (role === null && error)
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      </main>
    );
  if (role === "FORBIDDEN" || (role && role !== "ADMIN"))
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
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
      </main>
    );

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-10">
      <div className="mb-7 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Workspace / Events</p>
          <h1 className="mt-2 text-page-title font-semibold tracking-[-0.035em]">
            Application events
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Best-effort product activity from Workboard.
          </p>
        </div>
        <Button variant="outline" onClick={() => location.assign("/tasks")}>
          Tasks
        </Button>
      </div>

      <form
        onSubmit={applyFilters}
        className="mb-6 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="grid gap-1.5 text-sm">
          Event name
          <select
            className="h-10 rounded-md border border-input bg-background px-3"
            value={filters.eventName}
            onChange={(event) =>
              setFilters({ ...filters, eventName: event.target.value })
            }
          >
            <option value="">All events</option>
            {eventNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Source
          <select
            className="h-10 rounded-md border border-input bg-background px-3"
            value={filters.source}
            onChange={(event) =>
              setFilters({ ...filters, source: event.target.value })
            }
          >
            <option value="">All sources</option>
            <option value="BACKEND">Backend</option>
            <option value="FRONTEND">Frontend</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Actor ID
          <Input
            value={filters.actorId}
            onChange={(event) =>
              setFilters({ ...filters, actorId: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          Entity type
          <select
            className="h-10 rounded-md border border-input bg-background px-3"
            value={filters.entityType}
            onChange={(event) =>
              setFilters({ ...filters, entityType: event.target.value })
            }
          >
            <option value="">All entities</option>
            <option value="TASK">Task</option>
            <option value="COMMENT">Comment</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          Entity ID
          <Input
            value={filters.entityId}
            onChange={(event) =>
              setFilters({ ...filters, entityId: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          From
          <input
            className="h-10 rounded-md border border-input bg-background px-3"
            type="datetime-local"
            value={filters.from}
            onChange={(event) =>
              setFilters({ ...filters, from: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          To
          <input
            className="h-10 rounded-md border border-input bg-background px-3"
            type="datetime-local"
            value={filters.to}
            onChange={(event) =>
              setFilters({ ...filters, to: event.target.value })
            }
          />
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit" variant="primary">
            Apply filters
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFilters(emptyFilters);
              setApplied(emptyFilters);
              setMeta((current) => ({ ...current, page: 1 }));
            }}
          >
            Clear
          </Button>
        </div>
      </form>

      {error && (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <section
        className="overflow-hidden rounded-xl border border-border bg-card"
        aria-label="Event results"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Occurred</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td className="px-4 py-8 text-muted-foreground" colSpan={6}>
                    Loading events…
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-muted-foreground" colSpan={6}>
                    No events match these filters.
                  </td>
                </tr>
              ) : (
                events.map((item) => (
                  <Fragment key={item.eventId}>
                    <tr>
                      <td className="px-4 py-3 font-medium">
                        {item.eventName}
                      </td>
                      <td className="px-4 py-3">{item.source}</td>
                      <td
                        className="px-4 py-3 font-mono text-xs"
                        title={item.actorId}
                      >
                        {item.actorId.slice(0, 8)}…
                      </td>
                      <td className="px-4 py-3">
                        {item.entityType ? (
                          <span title={item.entityId}>
                            {item.entityType} {item.entityId?.slice(0, 8)}…
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {new Date(item.occurredAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          variant="link"
                          onClick={() =>
                            setExpanded(
                              expanded === item.eventId ? null : item.eventId,
                            )
                          }
                        >
                          {expanded === item.eventId ? "Hide" : "View"}
                        </Button>
                      </td>
                    </tr>
                    {expanded === item.eventId && (
                      <tr key={`${item.eventId}-metadata`}>
                        <td className="px-4 pb-4" colSpan={6}>
                          <pre className="overflow-x-auto rounded-lg bg-muted/50 p-3 text-xs">
                            {JSON.stringify(item.metadata, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm">
          <span className="text-muted-foreground">
            {meta.totalItems} events · Page {meta.page} of{" "}
            {Math.max(1, meta.totalPages)}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={meta.page <= 1 || loading}
              onClick={() =>
                setMeta((current) => ({ ...current, page: current.page - 1 }))
              }
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={meta.page >= meta.totalPages || loading}
              onClick={() =>
                setMeta((current) => ({ ...current, page: current.page + 1 }))
              }
            >
              Next
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
