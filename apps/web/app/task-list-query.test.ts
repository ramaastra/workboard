import assert from "node:assert/strict";
import test from "node:test";
import { buildTaskListQuery } from "./task-list-query";
import type { ListState } from "./task-controls";

const base: ListState = {
  view: "Created by me",
  search: "design",
  filters: [
    { field: "status", operator: "is", values: ["In progress", "Overdue"] },
    { field: "priority", operator: "is", values: ["High"] },
    { field: "category", operator: "is", values: ["Design"] },
    { field: "creator", operator: "is", values: ["Jordan Lee"] },
    { field: "due", operator: "before", values: ["2026-12-20"] },
  ],
  sort: "due",
  direction: "asc",
  size: 10,
  page: 2,
  visible: ["Status"],
};

test("task list state serializes to allowlisted server filters and page controls", () => {
  const query = buildTaskListQuery(base, [
    { id: "category-1", name: "Design" },
  ]);
  assert.equal(query.get("view"), "Created by me");
  assert.equal(query.get("search"), "design");
  assert.equal(query.get("status"), "IN_PROGRESS");
  assert.equal(query.get("overdue"), "true");
  assert.equal(query.get("priority"), "HIGH");
  assert.equal(query.get("categoryIds"), "category-1");
  assert.equal(query.get("creatorNames"), '["Jordan Lee"]');
  assert.equal(query.get("dueOperator"), "before");
  assert.equal(query.get("dueDate"), "2026-12-20");
  assert.equal(query.get("sort"), "dueDate");
  assert.equal(query.get("page"), "2");
  assert.equal(query.get("pageSize"), "10");
  assert.equal(query.get("visible"), null);
});

test("task search remains server-side even when its matching column is hidden", () => {
  const query = buildTaskListQuery({ ...base, filters: [], visible: [] }, []);
  assert.equal(query.get("search"), "design");
  assert.equal(query.get("page"), "2");
});
