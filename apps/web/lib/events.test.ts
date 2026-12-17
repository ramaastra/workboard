import assert from "node:assert/strict";
import test from "node:test";
import { createTaskViewDeduper } from "./events";

test("task view tracking emits once until the user leaves the task", () => {
  const tracker = createTaskViewDeduper();
  assert.equal(tracker.shouldSend("task-a"), true);
  assert.equal(tracker.shouldSend("task-a"), false);
  assert.equal(tracker.shouldSend("task-b"), true);
  tracker.reset();
  assert.equal(tracker.shouldSend("task-a"), true);
});
