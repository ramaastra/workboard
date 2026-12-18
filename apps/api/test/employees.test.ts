import assert from "node:assert/strict";
import test from "node:test";
import * as argon2 from "argon2";
import {
  ForbiddenException,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { EmployeesController } from "../src/employees/employees.controller";
import { EmployeesModule } from "../src/employees/employees.module";
import { EmployeesService } from "../src/employees/employees.service";
import {
  parseEmployeeListQuery,
  validateCreateEmployeeInput,
} from "../src/employees/employees.validation";
import { hashEmployeePassword } from "../src/employees/password-hasher";

test("Nest injects EmployeesService into EmployeesController", async () => {
  const app = await NestFactory.createApplicationContext(EmployeesModule, {
    logger: false,
  });
  try {
    const controller = app.get(EmployeesController) as unknown as {
      employees: unknown;
    };
    assert.ok(controller.employees instanceof EmployeesService);
  } finally {
    await app.close();
  }
});

test("password hashing uses Argon2id and preserves password verification", async () => {
  const hash = await hashEmployeePassword("a long employee passphrase");
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await argon2.verify(hash, "a long employee passphrase"), true);
  assert.equal(await argon2.verify(hash, "a different passphrase"), false);
});

const actor = { id: "admin-id", role: "ADMIN" as const };
const employee = {
  id: "employee-id",
  name: "Ada Example",
  email: "ada@example.com",
  role: "EMPLOYEE",
  createdAt: new Date("2025-01-01"),
};
function database(existing: unknown = null) {
  const calls: { create?: any; audit?: any } = {};
  const db: any = {
    $transaction: async (input: any) =>
      typeof input === "function"
        ? input({
            user: {
              findFirst: async () => existing,
              create: async (args: any) => {
                calls.create = args;
                return employee;
              },
            },
            auditLog: {
              create: async (args: any) => {
                calls.audit = args;
                return {};
              },
            },
          })
        : Promise.all(input),
    user: { findMany: async () => [employee], count: async () => 1 },
  };
  return { db, calls };
}

test("registration normalizes input and rejects role assignment", () => {
  assert.deepEqual(
    validateCreateEmployeeInput({
      name: " Ada ",
      email: " ADA@Example.COM ",
      password: "long-enough-password",
    }),
    { name: "Ada", email: "ada@example.com", password: "long-enough-password" },
  );
  assert.throws(
    () =>
      validateCreateEmployeeInput({
        name: "Ada",
        email: "ada@example.com",
        password: "long-enough-password",
        role: "ADMIN",
      }),
    UnprocessableEntityException,
  );
  assert.throws(
    () =>
      validateCreateEmployeeInput({
        name: "Ada",
        email: "ada@example.com",
        password: "short",
      }),
    UnprocessableEntityException,
  );
});

test("employee caller cannot invoke account creation", async () => {
  const { db } = database();
  const service = new EmployeesService(db, async () => "unused");
  await assert.rejects(
    service.create({ id: "employee", role: "EMPLOYEE" }, {}),
    ForbiddenException,
  );
});

test("admin creation always assigns employee role and omits password material", async () => {
  const { db, calls } = database();
  const service = new EmployeesService(
    db,
    async (password) => `hash:${password}`,
  );
  const result = await service.create(actor, {
    name: "Ada",
    email: "ADA@example.com",
    password: "long-enough-password",
  });
  assert.equal(calls.create.data.role, "EMPLOYEE");
  assert.equal(calls.create.data.email, "ada@example.com");
  assert.equal(calls.create.data.status, "ACTIVE");
  assert.equal(calls.create.data.passwordHash, "hash:long-enough-password");
  assert.equal(calls.audit.data.after.role, "EMPLOYEE");
  assert.equal("password" in calls.audit.data.after, false);
  assert.equal("passwordHash" in calls.audit.data.after, false);
  assert.equal("passwordHash" in result, false);
  assert.equal("password" in result, false);
});

test("registration rejects case-insensitive duplicate email", async () => {
  const { db } = database({ id: "duplicate" });
  const service = new EmployeesService(db, async () => "hash");
  await assert.rejects(
    service.create(actor, {
      name: "Ada",
      email: "ADA@example.com",
      password: "long-enough-password",
    }),
    ConflictException,
  );
});

test("employee list query is bounded and paginated", () => {
  assert.deepEqual(
    parseEmployeeListQuery({ page: "2", pageSize: "10", search: " ada " }),
    {
      page: 2,
      pageSize: 10,
      search: "ada",
      sort: "name",
      direction: "asc",
    },
  );
  assert.throws(
    () => parseEmployeeListQuery({ pageSize: "1000" }),
    UnprocessableEntityException,
  );
});
