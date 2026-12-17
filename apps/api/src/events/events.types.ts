export const frontendEventNames = [
  "task.viewed",
  "task.searched",
  "task.filtered",
] as const;

export const backendEventNames = [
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
] as const;

export type FrontendEventName = (typeof frontendEventNames)[number];
export type BackendEventName = (typeof backendEventNames)[number];
export type EventName = FrontendEventName | BackendEventName;
export type EventSource = "FRONTEND" | "BACKEND";
export type EventEntityType = "TASK" | "COMMENT";

export type EventMetadata = Record<string, unknown>;

export type NewEvent = {
  eventId: string;
  schemaVersion: 1;
  eventName: EventName;
  source: EventSource;
  actorId: string;
  entityType?: EventEntityType;
  entityId?: string;
  metadata: EventMetadata;
  occurredAt: Date;
  receivedAt: Date;
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const metadataKeys: Record<EventName, readonly string[]> = {
  "task.viewed": ["entryPoint", "selectedView"],
  "task.searched": [
    "searchLength",
    "matchedCount",
    "activeFilters",
    "selectedView",
  ],
  "task.filtered": ["activeFilters", "filterCount", "matchedCount"],
  "task.created": ["taskPriority", "newStatus"],
  "task.updated": ["updatedFields", "taskPriority", "newStatus"],
  "task.reassigned": [
    "previousAssigneeId",
    "newAssigneeId",
    "previousStatus",
    "newStatus",
  ],
  "task.submitted": ["previousStatus", "newStatus", "taskPriority"],
  "task.approved": ["previousStatus", "newStatus", "taskPriority"],
  "task.rejected": ["previousStatus", "newStatus", "taskPriority"],
  "task.reopened": ["previousStatus", "newStatus", "taskPriority"],
  "task.cancelled": ["previousStatus", "newStatus", "taskPriority"],
  "task.deleted": ["previousStatus", "taskPriority"],
  "comment.created": ["contentLength"],
  "comment.updated": ["contentLength"],
};

const statuses = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "CANCELLED"];
const priorities = ["LOW", "MEDIUM", "HIGH"];
const views = [
  "ALL_TASKS",
  "ASSIGNED_TO_ME",
  "CREATED_BY_ME",
  "AWAITING_REVIEW",
  "OVERDUE",
  "ALL_COMPANY_TASKS",
];
const filters = [
  "title",
  "status",
  "priority",
  "assignee",
  "creator",
  "category",
  "due",
  "created",
];

function exactKeys(value: Record<string, unknown>, allowed: readonly string[]) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function validCount(value: unknown) {
  return (
    Number.isInteger(value) &&
    (value as number) >= 0 &&
    (value as number) <= 1_000_000_000
  );
}

function validFilterNames(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= filters.length &&
    value.every((item) => typeof item === "string" && filters.includes(item)) &&
    new Set(value).size === value.length
  );
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function validateMetadata(eventName: EventName, value: unknown) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    !exactKeys(value as Record<string, unknown>, metadataKeys[eventName])
  )
    return false;
  const metadata = value as Record<string, unknown>;
  switch (eventName) {
    case "task.viewed":
      return (
        (metadata.entryPoint === undefined ||
          ["TASK_LIST", "DIRECT_LINK", "OTHER"].includes(
            metadata.entryPoint as string,
          )) &&
        (metadata.selectedView === undefined ||
          views.includes(metadata.selectedView as string))
      );
    case "task.searched":
      return (
        validCount(metadata.searchLength) &&
        (metadata.searchLength as number) <= 200 &&
        (metadata.matchedCount === undefined ||
          validCount(metadata.matchedCount)) &&
        (metadata.activeFilters === undefined ||
          validFilterNames(metadata.activeFilters)) &&
        (metadata.selectedView === undefined ||
          views.includes(metadata.selectedView as string))
      );
    case "task.filtered":
      return (
        validFilterNames(metadata.activeFilters) &&
        validCount(metadata.filterCount) &&
        metadata.filterCount === metadata.activeFilters.length &&
        (metadata.matchedCount === undefined ||
          validCount(metadata.matchedCount))
      );
    case "task.created":
      return (
        (metadata.taskPriority === undefined ||
          priorities.includes(metadata.taskPriority as string)) &&
        (metadata.newStatus === undefined ||
          statuses.includes(metadata.newStatus as string))
      );
    case "task.updated":
      return (
        (metadata.updatedFields === undefined ||
          (Array.isArray(metadata.updatedFields) &&
            metadata.updatedFields.length <= 8 &&
            metadata.updatedFields.every((field) =>
              [
                "title",
                "description",
                "assigneeId",
                "priority",
                "dueDate",
                "categoryIds",
                "status",
              ].includes(field as string),
            ))) &&
        (metadata.taskPriority === undefined ||
          priorities.includes(metadata.taskPriority as string)) &&
        (metadata.newStatus === undefined ||
          statuses.includes(metadata.newStatus as string))
      );
    case "task.reassigned":
      return (
        isUuid(metadata.previousAssigneeId) &&
        isUuid(metadata.newAssigneeId) &&
        statuses.includes(metadata.previousStatus as string) &&
        statuses.includes(metadata.newStatus as string)
      );
    case "task.submitted":
    case "task.approved":
    case "task.rejected":
    case "task.reopened":
    case "task.cancelled":
      return (
        statuses.includes(metadata.previousStatus as string) &&
        statuses.includes(metadata.newStatus as string) &&
        priorities.includes(metadata.taskPriority as string)
      );
    case "task.deleted":
      return (
        statuses.includes(metadata.previousStatus as string) &&
        priorities.includes(metadata.taskPriority as string)
      );
    case "comment.created":
    case "comment.updated":
      return (
        validCount(metadata.contentLength) &&
        (metadata.contentLength as number) <= 2000
      );
  }
}

export function isEventName(value: unknown): value is EventName {
  return (
    typeof value === "string" &&
    [...frontendEventNames, ...backendEventNames].includes(value as EventName)
  );
}

export function isFrontendEventName(
  value: unknown,
): value is FrontendEventName {
  return (
    typeof value === "string" &&
    frontendEventNames.includes(value as FrontendEventName)
  );
}

export function isBackendEventName(value: unknown): value is BackendEventName {
  return (
    typeof value === "string" &&
    backendEventNames.includes(value as BackendEventName)
  );
}

export function metadataByteLength(metadata: EventMetadata) {
  return Buffer.byteLength(JSON.stringify(metadata), "utf8");
}
