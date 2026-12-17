import assert from "node:assert/strict";
import test from "node:test";
import { TaskStatus } from "@prisma/client";
import { canViewTask, transition } from "./task-policy";

const creator = { id: "creator", role: "EMPLOYEE" as const };
const assignee = { id: "assignee", role: "EMPLOYEE" as const };
const task = { creatorId: creator.id, assigneeId: assignee.id };

test("task visibility is limited to participants unless the actor is an admin", () => {
  assert.equal(canViewTask(creator, task), true);
  assert.equal(canViewTask(assignee, task), true);
  assert.equal(canViewTask({ id: "other", role: "EMPLOYEE" }, task), false);
  assert.equal(canViewTask({ id: "other", role: "ADMIN" }, task), true);
});

test("workflow accepts only allowed transitions and requires a reason", () => {
  assert.equal(
    transition(TaskStatus.TODO, "start", assignee, task),
    TaskStatus.IN_PROGRESS,
  );
  assert.throws(() => transition(TaskStatus.TODO, "submit", assignee, task));
  assert.throws(() =>
    transition(TaskStatus.IN_REVIEW, "reject", creator, task),
  );
  assert.equal(
    transition(TaskStatus.IN_REVIEW, "reject", creator, task, "Needs revision"),
    TaskStatus.IN_PROGRESS,
  );
  assert.equal(
    transition(TaskStatus.DONE, "reopen", creator, task, "Work needs updates"),
    TaskStatus.IN_PROGRESS,
  );
  assert.throws(() =>
    transition(TaskStatus.CANCELLED, "start", assignee, task),
  );
});
