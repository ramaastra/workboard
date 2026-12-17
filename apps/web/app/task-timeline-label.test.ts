import assert from "node:assert/strict";
import test from "node:test";
import { taskAuditLabel } from "./task-timeline-label";

test("uses specific labels for known task audit actions", () => {
  assert.equal(taskAuditLabel("created"), "created this task");
  assert.equal(taskAuditLabel("approve"), "approved this task");
});

test("uses a neutral label for unknown or missing audit actions", () => {
  assert.equal(
    taskAuditLabel("future-action"),
    "recorded an activity on this task",
  );
  assert.equal(taskAuditLabel(undefined), "recorded an activity on this task");
});
