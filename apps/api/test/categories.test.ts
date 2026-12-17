import assert from "node:assert/strict";
import test from "node:test";
import {
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { PrismaClient } from "@prisma/client";
import type { Actor } from "../src/auth";
import { CategoriesController } from "../src/categories/categories.controller";
import { CategoriesModule } from "../src/categories/categories.module";
import { CategoriesService } from "../src/categories/categories.service";

const admin: Actor = { id: "admin-id", role: "ADMIN" };
const employee: Actor = { id: "employee-id", role: "EMPLOYEE" };
const existingCategory = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Design",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

type FakeOptions = {
  duplicate?: { id: string; name: string } | null;
  assignmentCount?: number;
  category?: typeof existingCategory | null;
};

test("Nest injects CategoriesService into CategoriesController", async () => {
  const app = await NestFactory.createApplicationContext(CategoriesModule, {
    logger: false,
  });
  try {
    const controller = app.get(CategoriesController) as unknown as {
      categories: unknown;
    };
    assert.ok(controller.categories instanceof CategoriesService);
  } finally {
    await app.close();
  }
});

function serviceWith(options: FakeOptions = {}) {
  const events: Array<{ type: string; args?: any }> = [];
  const category =
    options.category === undefined ? existingCategory : options.category;
  const tx: any = {
    category: {
      findFirst: async (args: any) => {
        events.push({ type: "findFirst", args });
        return options.duplicate ?? null;
      },
      findUnique: async () => category,
      create: async (args: any) => {
        events.push({ type: "create", args });
        return { ...existingCategory, name: args.data.name };
      },
      update: async (args: any) => {
        events.push({ type: "update", args });
        return { ...existingCategory, name: args.data.name };
      },
      delete: async (args: any) => {
        events.push({ type: "delete", args });
        return existingCategory;
      },
      findMany: async () => [existingCategory],
    },
    taskCategory: {
      count: async (args: any) => {
        events.push({ type: "taskCategory.count", args });
        return options.assignmentCount ?? 0;
      },
    },
    auditLog: {
      create: async (args: any) => {
        events.push({ type: "audit", args });
        return {};
      },
    },
  };
  const db: any = {
    category: tx.category,
    $transaction: async (callback: (transaction: unknown) => unknown) =>
      callback(tx),
  };
  return {
    service: new CategoriesService(db as PrismaClient),
    events,
  };
}

test("all authenticated callers can list categories", async () => {
  const { service } = serviceWith();
  assert.deepEqual(await service.list(), [existingCategory]);
});

test("only admins may create, rename, or delete categories", async () => {
  const { service, events } = serviceWith();
  await assert.rejects(
    service.create(employee, { name: "New" }),
    ForbiddenException,
  );
  await assert.rejects(
    service.rename(employee, "11111111-1111-4111-8111-111111111111", "New"),
    ForbiddenException,
  );
  await assert.rejects(
    service.delete(employee, "11111111-1111-4111-8111-111111111111"),
    ForbiddenException,
  );
  assert.equal(events.length, 0);
});

test("create trims the name and commits its audit record with the category", async () => {
  const { service, events } = serviceWith();
  const created = await service.create(admin, "  Research  ");
  assert.equal(created.name, "Research");
  assert.deepEqual(
    events.map((event) => event.type),
    ["findFirst", "create", "audit"],
  );
  assert.deepEqual(events[1].args.data, { name: "Research" });
  assert.deepEqual(events[2].args.data, {
    entityType: "CATEGORY",
    entityId: "11111111-1111-4111-8111-111111111111",
    actorId: admin.id,
    action: "created",
    after: { name: "Research" },
  });
});

test("create and rename reject case-insensitive duplicates", async () => {
  const duplicate = {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Design",
  };
  const createFixture = serviceWith({ duplicate });
  await assert.rejects(
    createFixture.service.create(admin, " design "),
    ConflictException,
  );
  assert.deepEqual(createFixture.events[0].args.where.name, {
    equals: "design",
    mode: "insensitive",
  });
  assert.equal(
    createFixture.events.some((event) => event.type === "audit"),
    false,
  );

  const renameFixture = serviceWith({ duplicate });
  await assert.rejects(
    renameFixture.service.rename(
      admin,
      "11111111-1111-4111-8111-111111111111",
      "DESIGN",
    ),
    ConflictException,
  );
  assert.equal(
    renameFixture.events.some((event) => event.type === "update"),
    false,
  );
});

test("rename audits the old and new names transactionally", async () => {
  const { service, events } = serviceWith();
  const renamed = await service.rename(
    admin,
    "11111111-1111-4111-8111-111111111111",
    "  Design Systems  ",
  );
  assert.equal(renamed.name, "Design Systems");
  assert.equal(events.at(-1)?.type, "audit");
  assert.deepEqual(events.at(-1)?.args.data.before, { name: "Design" });
  assert.deepEqual(events.at(-1)?.args.data.after, { name: "Design Systems" });
});

test("delete rejects categories assigned to soft-deleted tasks", async () => {
  const { service, events } = serviceWith({ assignmentCount: 1 });
  await assert.rejects(
    service.delete(admin, "11111111-1111-4111-8111-111111111111"),
    ConflictException,
  );
  assert.deepEqual(
    events.map((event) => event.type),
    ["taskCategory.count"],
  );
  assert.deepEqual(events[0].args.where, {
    categoryId: "11111111-1111-4111-8111-111111111111",
  });
});

test("unassigned delete audits before removing the category", async () => {
  const { service, events } = serviceWith();
  assert.deepEqual(
    await service.delete(admin, "11111111-1111-4111-8111-111111111111"),
    { id: "11111111-1111-4111-8111-111111111111" },
  );
  assert.deepEqual(
    events.map((event) => event.type),
    ["taskCategory.count", "audit", "delete"],
  );
  assert.deepEqual(events[1].args.data.before, { name: "Design" });
});

test("category name validation checks trimmed length", async () => {
  const { service } = serviceWith();
  await assert.rejects(
    service.create(admin, "    "),
    UnprocessableEntityException,
  );
  await assert.rejects(
    service.create(admin, "x".repeat(101)),
    UnprocessableEntityException,
  );
  assert.equal(
    (await service.create(admin, `  ${"x".repeat(100)}  `)).name.length,
    100,
  );
});
