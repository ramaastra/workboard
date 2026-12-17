import assert from "node:assert/strict";
import test from "node:test";
import { AuditEntityType, PrismaClient } from "@prisma/client";
import { EventsService } from "../events/events.service";
import { TasksService } from "./tasks.service";

const taskId = "4fc1f843-36c3-4f1e-9aa8-802423d08ed1";
const actorId = "00000000-0000-4000-8000-000000000001";
const commentId = "00000000-0000-4000-8000-000000000002";
const taskCreatedAt = new Date("2026-12-17T14:04:33.477Z");
const commentCreatedAt = new Date("2026-12-17T14:05:51.034Z");

test("task creation followed by a comment appears once per operation", async () => {
  const taskAudit = {
    id: "00000000-0000-4000-8000-000000000003",
    entityType: AuditEntityType.TASK,
    entityId: taskId,
    taskId,
    action: "created",
    createdAt: taskCreatedAt,
    actor: { id: actorId, name: "Super Admin" },
  };
  const comment = {
    id: commentId,
    taskId,
    authorId: actorId,
    content: "Comment after task creation",
    createdAt: commentCreatedAt,
    editedAt: null,
    author: { id: actorId, name: "Super Admin" },
  };
  const commentAudit = {
    id: "00000000-0000-4000-8000-000000000004",
    entityType: AuditEntityType.COMMENT,
    entityId: commentId,
    taskId,
    action: "created",
    createdAt: new Date("2026-12-17T14:05:51.036Z"),
    actor: { id: actorId, name: "Super Admin" },
  };
  const auditRows = [taskAudit, commentAudit];
  const db = {
    task: {
      findFirst: async () => ({
        id: taskId,
        creatorId: actorId,
        assigneeId: actorId,
        deletedAt: null,
      }),
    },
    comment: {
      findMany: async () => [comment],
    },
    auditLog: {
      findMany: async ({ where }: { where: { entityType: AuditEntityType } }) =>
        auditRows.filter(
          (entry) =>
            entry.taskId === taskId && entry.entityType === where.entityType,
        ),
    },
    $transaction: async (queries: Promise<unknown>[]) => Promise.all(queries),
  } as unknown as PrismaClient;

  const events = {
    captureBackend: async () => true,
  } as unknown as EventsService;
  const service = new TasksService(db, events);
  const timeline = await service.timeline(taskId, {
    id: actorId,
    role: "EMPLOYEE",
  });

  assert.deepEqual(
    timeline.map((entry) => entry.kind),
    ["audit", "comment"],
  );
  assert.equal(timeline.filter((entry) => entry.kind === "audit").length, 1);
  const taskCreation = timeline.find((entry) => entry.kind === "audit");
  assert.ok(taskCreation && "action" in taskCreation.item);
  assert.equal(taskCreation.item.action, "created");
  assert.equal(
    timeline.find((entry) => entry.kind === "comment")?.item.id,
    commentId,
  );
  assert.equal(auditRows.length, 2, "comment audit history remains stored");
});
