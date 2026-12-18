import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { CategoriesService } from "./categories/categories.service";
import { EmployeesService } from "./employees/employees.service";
import { TasksService } from "./tasks/tasks.service";

const hasDatabase = Boolean(process.env.DATABASE_URL);

test(
  "employee and category lists search, filter, sort, paginate, and count soft-deleted task references",
  { skip: !hasDatabase },
  async () => {
    const db = new PrismaClient();
    const adminId = randomUUID();
    const activeEmployeeId = randomUUID();
    const invitedEmployeeId = randomUUID();
    const pendingInvitationId = randomUUID();
    const categoryId = randomUUID();
    const unusedCategoryId = randomUUID();
    const taskId = randomUUID();
    const activeTaskId = randomUUID();
    const suffix = randomUUID();

    try {
      await db.user.createMany({
        data: [
          {
            id: adminId,
            name: "List Test Admin",
            email: `list-admin-${suffix}@example.test`,
            passwordHash: "integration-test-hash",
            role: "ADMIN",
            status: "ACTIVE",
          },
          {
            id: activeEmployeeId,
            name: "List Test Employee",
            email: `list-employee-${suffix}@example.test`,
            passwordHash: "integration-test-hash",
            role: "EMPLOYEE",
            status: "ACTIVE",
          },
          {
            id: invitedEmployeeId,
            name: "List Invited Employee",
            email: `list-invited-${suffix}@example.test`,
            role: "EMPLOYEE",
            status: "INVITED",
          },
        ],
      });
      await db.category.createMany({
        data: [
          { id: categoryId, name: `Used ${suffix}` },
          { id: unusedCategoryId, name: `Unused ${suffix}` },
        ],
      });
      await db.invitation.create({
        data: {
          id: pendingInvitationId,
          name: "Pending List Invitee",
          email: `list-pending-${suffix}@example.test`,
          tokenHash: randomUUID().replaceAll("-", "").padEnd(64, "a"),
          expiresAt: new Date(Date.now() + 60_000),
          invitedById: adminId,
        },
      });
      await db.task.create({
        data: {
          id: taskId,
          title: `Soft deleted list task ${suffix}`,
          description: "Integration fixture",
          creatorId: adminId,
          assigneeId: activeEmployeeId,
          deletedAt: new Date(),
          categories: { create: [{ categoryId }] },
        },
      });
      await db.task.create({
        data: {
          id: activeTaskId,
          title: `List searchable task ${suffix}`,
          description: "Active task fixture",
          creatorId: adminId,
          assigneeId: activeEmployeeId,
        },
      });

      const employees = new EmployeesService(db, async () => "unused-hash");
      const employeePage = await employees.list({
        search: suffix,
        role: "EMPLOYEE",
        sort: "email",
        direction: "desc",
        page: "1",
        pageSize: "1",
      });
      assert.equal(employeePage.meta.totalItems, 1);
      assert.equal(employeePage.data[0].id, activeEmployeeId);
      assert.equal("passwordHash" in employeePage.data[0], false);

      const directory = await new EmployeesService(
        db,
        async () => "unused-hash",
      ).listManagement(
        { id: adminId, role: "ADMIN" },
        {
          search: suffix,
          role: "EMPLOYEE",
          sort: "email",
          direction: "asc",
          page: "1",
          pageSize: "10",
        },
      );
      assert.equal(directory.meta.totalItems, 2);
      assert.deepEqual(directory.data.map((row) => row.recordType).sort(), [
        "employee",
        "invitation",
      ]);
      assert.equal(
        directory.data.find((row) => row.id === pendingInvitationId)?.status,
        "INVITED",
      );
      const invitedOnly = await employees.listManagement(
        { id: adminId, role: "ADMIN" },
        { search: suffix, status: "INVITED" },
      );
      assert.equal(invitedOnly.meta.totalItems, 1);
      assert.equal(invitedOnly.data[0].id, pendingInvitationId);
      assert.equal(
        "passwordHash" in (directory.data[0] as Record<string, unknown>),
        false,
      );

      const tasks = new TasksService(db, {} as never);
      const taskPage = await tasks.list(
        { id: adminId, role: "ADMIN" },
        {
          search: `List searchable task ${suffix}`,
          sort: "title",
          direction: "asc",
          page: "1",
          pageSize: "1",
        },
      );
      assert.equal(taskPage.meta.totalItems, 1);
      assert.equal(taskPage.data[0].id, activeTaskId);

      const categories = new CategoriesService(db);
      const usedPage = await categories.list({
        search: suffix,
        usage: "used",
        sort: "taskCount",
        direction: "desc",
        page: "1",
        pageSize: "10",
      });
      assert.ok(!Array.isArray(usedPage));
      assert.equal(usedPage.meta.totalItems, 1);
      assert.equal(usedPage.data[0].id, categoryId);
      assert.equal(usedPage.data[0].taskCount, 1);

      const unusedPage = await categories.list({
        search: suffix,
        usage: "unused",
        page: "1",
        pageSize: "10",
      });
      assert.ok(!Array.isArray(unusedPage));
      assert.equal(unusedPage.meta.totalItems, 1);
      assert.equal(unusedPage.data[0].id, unusedCategoryId);
      assert.equal(unusedPage.data[0].taskCount, 0);
    } finally {
      await db.invitation.deleteMany({ where: { id: pendingInvitationId } });
      await db.taskCategory.deleteMany({ where: { taskId } });
      await db.task.deleteMany({
        where: { id: { in: [taskId, activeTaskId] } },
      });
      await db.category.deleteMany({
        where: { id: { in: [categoryId, unusedCategoryId] } },
      });
      await db.user.deleteMany({
        where: {
          id: { in: [adminId, activeEmployeeId, invitedEmployeeId] },
        },
      });
      await db.$disconnect();
    }
  },
);
