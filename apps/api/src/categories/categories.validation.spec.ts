import assert from "node:assert/strict";
import test from "node:test";
import { UnprocessableEntityException } from "@nestjs/common";
import { parseCategoryListQuery } from "./categories.validation";

test("category list accepts bounded search, usage, sorting, and pagination", () => {
  assert.deepEqual(
    parseCategoryListQuery({
      page: "3",
      pageSize: "10",
      search: " Design ",
      usage: "used",
      sort: "taskCount",
      direction: "desc",
    }),
    {
      page: 3,
      pageSize: 10,
      search: "Design",
      usage: "used",
      sort: "taskCount",
      direction: "desc",
    },
  );
});

test("category list rejects unsupported, unbounded, and invalid query values", () => {
  for (const query of [
    { usage: "archived" },
    { sort: "passwordHash" },
    { direction: "sideways" },
    { search: "x".repeat(101) },
    { pageSize: "101" },
    { metadata: "secret" },
  ])
    assert.throws(
      () => parseCategoryListQuery(query),
      UnprocessableEntityException,
    );
});
