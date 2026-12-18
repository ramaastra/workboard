import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Actor } from "../auth";
import { parseCategoryListQuery } from "./categories.validation";

export class CategoriesService {
  constructor(private readonly db: PrismaClient) {}

  async list(query?: Record<string, string | undefined>) {
    if (!query || Object.keys(query).length === 0)
      return this.db.category.findMany({ orderBy: { name: "asc" } });

    const { page, pageSize, search, usage, sort, direction } =
      parseCategoryListQuery(query);
    const where: Prisma.CategoryWhereInput = {
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
      ...(usage === "used"
        ? { tasks: { some: {} } }
        : usage === "unused"
          ? { tasks: { none: {} } }
          : {}),
    };
    const orderBy: Prisma.CategoryOrderByWithRelationInput =
      sort === "taskCount"
        ? { tasks: { _count: direction } }
        : { [sort]: direction };
    const [rows, totalItems] = await this.db.$transaction([
      this.db.category.findMany({
        where,
        select: {
          id: true,
          name: true,
          createdAt: true,
          _count: { select: { tasks: true } },
        },
        orderBy: [orderBy, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.category.count({ where }),
    ]);
    return {
      data: rows.map(({ _count, ...category }) => ({
        ...category,
        taskCount: _count.tasks,
      })),
      meta: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / pageSize),
      },
    };
  }

  async create(actor: Actor, rawName: unknown) {
    this.assertAdmin(actor);
    const name = this.validateName(rawName);
    try {
      return await this.db.$transaction(async (tx) => {
        await this.assertNameAvailable(tx, name);
        const category = await tx.category.create({ data: { name } });
        await tx.auditLog.create({
          data: {
            entityType: "CATEGORY",
            entityId: category.id,
            actorId: actor.id,
            action: "created",
            after: { name: category.name },
          },
        });
        return category;
      });
    } catch (error) {
      this.mapDuplicate(error);
    }
  }

  async rename(actor: Actor, id: string, rawName: unknown) {
    this.assertAdmin(actor);
    this.validateId(id);
    const name = this.validateName(rawName);
    try {
      return await this.db.$transaction(async (tx) => {
        const before = await tx.category.findUnique({ where: { id } });
        if (!before) throw new NotFoundException("Category not found");
        await this.assertNameAvailable(tx, name, id);
        const category = await tx.category.update({
          where: { id },
          data: { name },
        });
        await tx.auditLog.create({
          data: {
            entityType: "CATEGORY",
            entityId: id,
            actorId: actor.id,
            action: "updated",
            before: { name: before.name },
            after: { name: category.name },
          },
        });
        return category;
      });
    } catch (error) {
      this.mapDuplicate(error);
    }
  }

  async delete(actor: Actor, id: string) {
    this.assertAdmin(actor);
    this.validateId(id);
    return this.db.$transaction(async (tx) => {
      const before = await tx.category.findUnique({ where: { id } });
      if (!before) throw new NotFoundException("Category not found");
      // TaskCategory rows remain attached when tasks are soft-deleted.
      const assignmentCount = await tx.taskCategory.count({
        where: { categoryId: id },
      });
      if (assignmentCount > 0)
        throw new ConflictException("Category is assigned to a task");
      await tx.auditLog.create({
        data: {
          entityType: "CATEGORY",
          entityId: id,
          actorId: actor.id,
          action: "deleted",
          before: { name: before.name },
        },
      });
      await tx.category.delete({ where: { id } });
      return { id };
    });
  }

  private assertAdmin(actor: Actor) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
  }

  private validateName(value: unknown) {
    if (typeof value !== "string")
      throw new UnprocessableEntityException("Category name is required");
    const name = value.trim();
    if (!name || [...name].length > 100)
      throw new UnprocessableEntityException(
        "Category name must be 1 to 100 characters",
      );
    return name;
  }

  private validateId(value: string) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
      )
    )
      throw new UnprocessableEntityException("Invalid category ID");
  }

  private async assertNameAvailable(
    tx: Prisma.TransactionClient,
    name: string,
    excludeId?: string,
  ) {
    const existing = await tx.category.findFirst({
      where: {
        name: { equals: name, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) throw new ConflictException("Category name already exists");
  }

  private mapDuplicate(error: unknown): never {
    if (
      error instanceof ConflictException ||
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002")
    )
      throw new ConflictException("Category name already exists");
    throw error;
  }
}
