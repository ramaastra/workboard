import assert from "node:assert/strict";
import test from "node:test";
import { UnprocessableEntityException } from "@nestjs/common";
import { parseEmployeeListQuery } from "./employees.validation";

test("employee list accepts bounded role, sort, search, and page filters", () => {
  assert.deepEqual(
    parseEmployeeListQuery({
      role: "ADMIN",
      search: " Taylor ",
      sort: "createdAt",
      direction: "desc",
      page: "2",
      pageSize: "10",
    }),
    {
      role: "ADMIN",
      search: "Taylor",
      sort: "createdAt",
      direction: "desc",
      page: 2,
      pageSize: 10,
    },
  );
});

test("employee list accepts invitation lifecycle statuses", () => {
  assert.equal(parseEmployeeListQuery({ status: "INVITED" }).status, "INVITED");
  assert.equal(parseEmployeeListQuery({ status: "EXPIRED" }).status, "EXPIRED");
});

test("employee list rejects unsupported filters, roles, sorts, and directions", () => {
  for (const query of [
    { role: "INVITED" },
    { status: "DISABLED" },
    { sort: "passwordHash" },
    { direction: "sideways" },
    { search: "x".repeat(201) },
    { pageSize: "101" },
    { private: "true" },
  ])
    assert.throws(
      () => parseEmployeeListQuery(query),
      UnprocessableEntityException,
    );
});
