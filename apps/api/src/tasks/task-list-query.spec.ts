import assert from "node:assert/strict";
import test from "node:test";
import { UnprocessableEntityException } from "@nestjs/common";
import { parseTaskListQuery } from "./task-list-query";

test("task list validates and parses all server query controls", () => {
  assert.deepEqual(
    parseTaskListQuery({
      page: "2",
      pageSize: "10",
      search: "design",
      view: "Created by me",
      status: "TODO,IN_PROGRESS",
      priority: "HIGH",
      categoryIds: "00000000-0000-4000-8000-000000000001",
      assigneeNames: '["Jordan Lee"]',
      title: "release",
      dueOperator: "before",
      dueDate: "2026-12-20",
      dueFrom: "2026-12-01",
      createdTo: "2026-12-31",
      sort: "dueDate",
      direction: "asc",
    }),
    {
      page: 2,
      pageSize: 10,
      search: "design",
      view: "Created by me",
      status: ["TODO", "IN_PROGRESS"],
      priority: ["HIGH"],
      categoryIds: ["00000000-0000-4000-8000-000000000001"],
      assigneeNames: ["Jordan Lee"],
      creatorNames: [],
      title: "release",
      dueOperator: "before",
      dueDate: "2026-12-20",
      dueFrom: "2026-12-01",
      createdTo: "2026-12-31",
      overdue: false,
      sort: "dueDate",
      direction: "asc",
    },
  );
});

test("task list rejects invalid query keys, values, and bounds", () => {
  for (const query of [
    { sort: "passwordHash" },
    { direction: "sideways" },
    { status: "UNKNOWN" },
    { priority: "URGENT" },
    { categoryIds: "not-a-uuid" },
    { overdue: "maybe" },
    { pageSize: "101" },
    { search: "x".repeat(201) },
    { filters: "raw" },
  ])
    assert.throws(
      () => parseTaskListQuery(query),
      UnprocessableEntityException,
    );
});
