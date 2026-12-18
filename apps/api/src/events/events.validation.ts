import { BadRequestException, ForbiddenException } from "@nestjs/common";
import type { EventQuery } from "./events.store";
import {
  EventEntityType,
  EventSource,
  isEventName,
  isFrontendEventName,
  isUuid,
  metadataByteLength,
  validateMetadata,
} from "./events.types";

const requestKeys = [
  "eventId",
  "schemaVersion",
  "eventName",
  "entityType",
  "entityId",
  "metadata",
  "occurredAt",
];
const queryKeys = [
  "page",
  "pageSize",
  "search",
  "eventName",
  "source",
  "actorId",
  "entityType",
  "entityId",
  "from",
  "to",
  "sort",
  "direction",
];

export function validateFrontendEventBody(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Invalid event payload");
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => !requestKeys.includes(key)))
    throw new BadRequestException("Unexpected event fields");
  if (
    !isUuid(body.eventId) ||
    body.schemaVersion !== 1 ||
    !isFrontendEventName(body.eventName)
  )
    throw new BadRequestException("Unsupported or invalid event");
  if (
    body.entityType !== undefined &&
    body.entityType !== "TASK" &&
    body.entityType !== "COMMENT"
  )
    throw new BadRequestException("Invalid event entity type");
  if (body.entityId !== undefined && !isUuid(body.entityId))
    throw new BadRequestException("Invalid event entity ID");
  if ((body.entityType === undefined) !== (body.entityId === undefined))
    throw new BadRequestException(
      "Entity type and ID must be provided together",
    );
  if (body.eventName === "task.viewed" && body.entityType !== "TASK")
    throw new BadRequestException("Task views require a task reference");
  if (body.eventName !== "task.viewed" && body.entityType !== undefined)
    throw new BadRequestException(
      "This event does not accept an entity reference",
    );
  if (
    typeof body.occurredAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(
      body.occurredAt,
    )
  )
    throw new BadRequestException("Invalid event timestamp");
  const occurredAt = new Date(body.occurredAt);
  if (
    Number.isNaN(occurredAt.getTime()) ||
    occurredAt.getTime() > Date.now() + 5 * 60_000 ||
    occurredAt.getTime() < Date.now() - 7 * 24 * 60 * 60_000
  )
    throw new BadRequestException(
      "Event timestamp is outside the allowed range",
    );
  if (
    !validateMetadata(body.eventName, body.metadata) ||
    metadataByteLength(body.metadata as Record<string, unknown>) > 4096
  )
    throw new BadRequestException("Invalid event metadata");
  return {
    eventId: body.eventId,
    schemaVersion: 1 as const,
    eventName: body.eventName,
    ...(body.entityType
      ? { entityType: body.entityType as EventEntityType }
      : {}),
    ...(body.entityId ? { entityId: body.entityId as string } : {}),
    metadata: body.metadata as Record<string, unknown>,
    occurredAt,
  };
}

export function createFrontendEventInput(actorId: string, value: unknown) {
  const body = validateFrontendEventBody(value);
  return {
    ...body,
    eventName: body.eventName,
    source: "FRONTEND" as const,
    actorId,
  };
}

function parseDate(value: string | undefined, field: string) {
  if (value === undefined) return undefined;
  const date = new Date(value);
  if (
    !/^\d{4}-\d{2}-\d{2}(?:T.*Z)?$/.test(value) ||
    Number.isNaN(date.getTime()) ||
    (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
      date.toISOString().slice(0, 10) !== value)
  )
    throw new BadRequestException(`Invalid ${field} date`);
  return date;
}

export function parseEventQuery(
  query: Record<string, string | undefined>,
): EventQuery {
  if (Object.keys(query).some((key) => !queryKeys.includes(key)))
    throw new BadRequestException("Unexpected event filter");
  const page = query.page === undefined ? 1 : Number(query.page);
  const pageSize = query.pageSize === undefined ? 20 : Number(query.pageSize);
  const search = query.search?.trim();
  const sort = query.sort ?? "occurredAt";
  const direction = (query.direction ?? "desc") as "asc" | "desc";
  if (!Number.isInteger(page) || page < 1 || page > 100_000)
    throw new BadRequestException("Invalid page");
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
    throw new BadRequestException("Invalid page size");
  if (search && search.length > 200)
    throw new BadRequestException("Search must be at most 200 characters");
  if (
    !["occurredAt", "eventName", "source", "actorId", "entityId"].includes(sort)
  )
    throw new BadRequestException("Invalid event sort field");
  if (direction !== "asc" && direction !== "desc")
    throw new BadRequestException("Invalid sort direction");
  if (query.eventName !== undefined && !isEventName(query.eventName))
    throw new BadRequestException("Invalid event name");
  if (query.source && query.source !== "FRONTEND" && query.source !== "BACKEND")
    throw new BadRequestException("Invalid event source");
  if (query.actorId !== undefined && !isUuid(query.actorId))
    throw new BadRequestException("Invalid actor ID");
  if (query.entityId !== undefined && !isUuid(query.entityId))
    throw new BadRequestException("Invalid entity ID");
  if (
    query.entityType !== undefined &&
    query.entityType !== "TASK" &&
    query.entityType !== "COMMENT"
  )
    throw new BadRequestException("Invalid entity type");
  const from = parseDate(query.from, "from");
  const to = parseDate(query.to, "to");
  if (from && to && from > to)
    throw new BadRequestException("Start date must be before end date");
  return {
    page,
    pageSize,
    ...(search ? { search } : {}),
    sort: sort as EventQuery["sort"],
    direction,
    ...(query.eventName ? { eventName: query.eventName } : {}),
    ...(query.source ? { source: query.source as EventSource } : {}),
    ...(query.actorId ? { actorId: query.actorId } : {}),
    ...(query.entityType
      ? { entityType: query.entityType as EventEntityType }
      : {}),
    ...(query.entityId ? { entityId: query.entityId } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}

export function assertEventAdmin(role: string) {
  if (role !== "ADMIN") throw new ForbiddenException();
}
