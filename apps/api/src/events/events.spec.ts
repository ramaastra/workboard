import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenException } from "@nestjs/common";
import { EventWriter, EventsService } from "./events.service";
import { PrismaService } from "../prisma.service";
import {
  assertEventAdmin,
  createFrontendEventInput,
  parseEventQuery,
  validateFrontendEventBody,
} from "./events.validation";

const actorId = "3f7b7c21-c3f2-4e18-b8ad-3c8fd574ef26";
const taskId = "707f523c-c085-45ef-944c-e94437f7cbbd";
const eventId = "87f9aa9b-195b-4f57-90e4-a9b0f788107c";

function frontendEvent(extra: Record<string, unknown> = {}) {
  return {
    eventId,
    schemaVersion: 1,
    eventName: "task.viewed",
    entityType: "TASK",
    entityId: taskId,
    metadata: { entryPoint: "DIRECT_LINK" },
    occurredAt: new Date().toISOString(),
    ...extra,
  };
}

test("event metadata is event-specific, bounded, and rejects unknown fields", () => {
  assert.equal(
    validateFrontendEventBody(frontendEvent()).eventName,
    "task.viewed",
  );
  assert.throws(() =>
    validateFrontendEventBody(
      frontendEvent({ metadata: { entryPoint: "DIRECT_LINK", email: "x" } }),
    ),
  );
  assert.throws(() =>
    validateFrontendEventBody(frontendEvent({ eventName: "task.deleted" })),
  );
  assert.throws(() => validateFrontendEventBody(frontendEvent({ actorId })));
  assert.throws(() =>
    validateFrontendEventBody(
      frontendEvent({
        eventName: "task.searched",
        metadata: { searchLength: 2 },
        entityType: "COMMENT",
      }),
    ),
  );
  const search = validateFrontendEventBody(
    frontendEvent({
      eventName: "task.searched",
      entityType: undefined,
      entityId: undefined,
      metadata: {
        searchLength: 2,
        matchedCount: 3,
        activeFilters: ["status"],
        selectedView: "ALL_TASKS",
      },
    }),
  );
  assert.equal(search.metadata.matchedCount, 3);
  const filtered = validateFrontendEventBody({
    ...frontendEvent(),
    eventName: "task.filtered",
    entityType: undefined,
    entityId: undefined,
    metadata: { activeFilters: ["status"], filterCount: 1, matchedCount: 3 },
  });
  assert.equal(filtered.metadata.matchedCount, 3);
});

test("frontend ingestion input derives actor identity from the authenticated actor", () => {
  const input = createFrontendEventInput(actorId, frontendEvent());
  assert.equal(input.actorId, actorId);
  assert.equal(input.source, "FRONTEND");
});

test("duplicate event IDs are idempotent and storage failures are best effort", async () => {
  const ids = new Set<string>();
  const emptyPage = {
    data: [],
    meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
  };
  const store = {
    insertOnce: async (event: { eventId: string }) => {
      ids.add(event.eventId);
    },
    list: async () => emptyPage,
  };
  const service = new EventsService(store);
  const event = {
    eventId,
    eventName: "task.approved" as const,
    source: "BACKEND" as const,
    actorId,
    entityType: "TASK" as const,
    entityId: taskId,
    metadata: {
      previousStatus: "IN_REVIEW",
      newStatus: "DONE",
      taskPriority: "HIGH",
    },
  };
  assert.equal(await service.capture(event), true);
  assert.equal(await service.capture(event), true);
  assert.equal(ids.size, 1);
  const unavailable = new EventsService({
    insertOnce: async () => {
      throw new Error("database unavailable");
    },
    list: async () => emptyPage,
  });
  assert.equal(await unavailable.capture(event), false);
});

test("event listing authorization and pagination/filter validation", async () => {
  assert.throws(() => assertEventAdmin("EMPLOYEE"), ForbiddenException);
  assert.doesNotThrow(() => assertEventAdmin("ADMIN"));
  assert.deepEqual(
    parseEventQuery({ page: "2", pageSize: "25", source: "BACKEND", actorId }),
    {
      page: 2,
      pageSize: 25,
      source: "BACKEND",
      actorId,
      sort: "occurredAt",
      direction: "desc",
    },
  );
  assert.throws(() => parseEventQuery({ pageSize: "101" }));
  assert.throws(() => parseEventQuery({ unbounded: "true" }));
  assert.deepEqual(
    parseEventQuery({
      search: " task.created ",
      sort: "eventName",
      direction: "asc",
    }),
    {
      page: 1,
      pageSize: 20,
      search: "task.created",
      sort: "eventName",
      direction: "asc",
    },
  );
  assert.throws(() => parseEventQuery({ search: "x".repeat(201) }));
  assert.throws(() => parseEventQuery({ sort: "metadata" }));
  assert.throws(() => parseEventQuery({ direction: "sideways" }));
});

test("event listing adds actor and task names with detail links only", async () => {
  const event = {
    eventId,
    schemaVersion: 1,
    eventName: "task.viewed" as const,
    source: "FRONTEND" as const,
    actorId,
    entityType: "TASK" as const,
    entityId: taskId,
    metadata: { entryPoint: "DIRECT_LINK" },
    occurredAt: new Date(),
    receivedAt: new Date(),
  };
  const db = {
    user: {
      findMany: async () => [
        { id: actorId, name: "Ari Employee", status: "ACTIVE" },
      ],
    },
    task: {
      findMany: async () => [{ id: taskId, title: "Review quarterly plan" }],
    },
    comment: { findMany: async () => [] },
  } as unknown as PrismaService;
  const store = {
    insertOnce: async () => undefined,
    list: async () => ({
      data: [event],
      meta: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
    }),
  } as unknown as EventWriter;
  const service = new EventsService(store, db);

  const result = await service.list({ page: 1, pageSize: 20 });
  assert.equal(result.data[0].actorName, "Ari Employee");
  assert.equal(result.data[0].actorHref, `/employees/${actorId}`);
  assert.equal(result.data[0].entityName, "Review quarterly plan");
  assert.equal(result.data[0].entityHref, `/tasks/${taskId}`);
  assert.equal("description" in result.data[0], false);
});
