import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  PrismaClient,
  TaskPriority,
  TaskStatus,
  AuditEntityType,
  Prisma,
} from "@prisma/client";
import {
  assertCanEditTask,
  assertCanViewTask,
  assertCategories,
  TaskActor,
  transition,
} from "./task-policy";
import { EventsService } from "../events/events.service";

const taskSelect = {
  id: true,
  title: true,
  description: true,
  creatorId: true,
  assigneeId: true,
  status: true,
  priority: true,
  dueDate: true,
  version: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  creator: { select: { id: true, name: true, email: true } },
  assignee: { select: { id: true, name: true, email: true } },
  categories: { include: { category: true } },
} satisfies Prisma.TaskSelect;
type TaskData = {
  title?: string;
  description?: string;
  assigneeId?: string;
  priority?: TaskPriority;
  dueDate?: string | null;
  categoryIds?: string[];
};

export class TasksService {
  constructor(
    private readonly db: PrismaClient,
    private readonly events: EventsService,
  ) {}

  private validateTaskInput(input: TaskData) {
    if (
      input.title !== undefined &&
      (input.title.trim().length < 3 || input.title.length > 150)
    )
      throw new UnprocessableEntityException(
        "Title must be 3 to 150 characters",
      );
    if (
      input.description !== undefined &&
      (input.description.length < 1 || input.description.length > 5000)
    )
      throw new UnprocessableEntityException(
        "Description must be 1 to 5000 characters",
      );
    if (
      input.priority !== undefined &&
      !Object.values(TaskPriority).includes(input.priority)
    )
      throw new UnprocessableEntityException("Invalid priority");
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (const id of input.categoryIds ?? [])
      if (!uuid.test(id))
        throw new UnprocessableEntityException("Invalid category ID");
    if (input.assigneeId && !uuid.test(input.assigneeId))
      throw new UnprocessableEntityException("Invalid assignee ID");
  }

  private async getVisible(id: string, actor: TaskActor) {
    const task = await this.db.task.findFirst({
      where: { id, deletedAt: null },
      select: taskSelect,
    });
    if (!task) throw new NotFoundException("Task not found");
    assertCanViewTask(actor, task);
    return task;
  }
  private async categories(tx: Prisma.TransactionClient, ids: string[]) {
    assertCategories(ids);
    const count = await tx.category.count({ where: { id: { in: ids } } });
    if (count !== ids.length)
      throw new UnprocessableEntityException(
        "One or more categories do not exist",
      );
  }
  private audit(
    tx: Prisma.TransactionClient,
    actor: TaskActor,
    taskId: string,
    action: string,
    before: unknown,
    after: unknown,
    reason?: string,
  ) {
    return tx.auditLog.create({
      data: {
        entityType: AuditEntityType.TASK,
        entityId: taskId,
        taskId,
        actorId: actor.id,
        action,
        before: before as Prisma.InputJsonValue,
        after: after as Prisma.InputJsonValue,
        reason,
      },
    });
  }
  private async cas(
    tx: Prisma.TransactionClient,
    id: string,
    version: number,
    extra: Prisma.TaskWhereInput,
    data: Prisma.TaskUpdateManyMutationInput,
  ) {
    const result = await tx.task.updateMany({
      where: { id, version, deletedAt: null, ...extra },
      data: { ...data, version: { increment: 1 } },
    });
    if (result.count !== 1)
      throw new ConflictException(
        "Task version is stale or the task state changed",
      );
  }

  async create(actor: TaskActor, input: TaskData) {
    this.validateTaskInput(input);
    if (
      !input.title ||
      input.title.trim().length < 3 ||
      input.title.length > 150 ||
      !input.description ||
      input.description.length > 5000 ||
      !input.assigneeId ||
      !input.categoryIds
    ) {
      throw new UnprocessableEntityException("Invalid task fields");
    }
    assertCategories(input.categoryIds);
    const task = await this.db.$transaction(async (tx) => {
      const assignee = await tx.user.findFirst({
        where: { id: input.assigneeId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!assignee)
        throw new UnprocessableEntityException(
          "Assignee must be an active employee",
        );
      await this.categories(tx, input.categoryIds!);
      const created = await tx.task.create({
        data: {
          title: input.title!.trim(),
          description: input.description!,
          creatorId: actor.id,
          assigneeId: input.assigneeId!,
          priority: input.priority ?? "MEDIUM",
          dueDate: input.dueDate ? this.parseDate(input.dueDate) : null,
          categories: {
            create: input.categoryIds!.map((categoryId) => ({ categoryId })),
          },
        },
        select: taskSelect,
      });
      await this.audit(
        tx,
        actor,
        created.id,
        "created",
        null,
        this.snapshot(created),
      );
      return created;
    });
    await this.events.captureBackend(
      "task.created",
      actor.id,
      "TASK",
      task.id,
      {
        taskPriority: task.priority,
        newStatus: task.status,
      },
    );
    return task;
  }

  async list(actor: TaskActor, q: Record<string, string | undefined>) {
    const page = Math.max(1, Number(q.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 20));
    const categoryIds = q.categoryIds?.split(",").filter(Boolean);
    const status = q.status?.split(",").filter(Boolean) as
      | TaskStatus[]
      | undefined;
    const priority = q.priority?.split(",").filter(Boolean) as
      | TaskPriority[]
      | undefined;
    if (status?.some((x) => !Object.values(TaskStatus).includes(x)))
      throw new UnprocessableEntityException("Invalid status filter");
    if (priority?.some((x) => !Object.values(TaskPriority).includes(x)))
      throw new UnprocessableEntityException("Invalid priority filter");
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (categoryIds?.some((x) => !uuid.test(x)))
      throw new UnprocessableEntityException("Invalid category filter");
    for (const value of [q.from, q.to])
      if (value && Number.isNaN(Date.parse(value)))
        throw new UnprocessableEntityException("Invalid date filter");
    if (q.search && q.search.length > 200)
      throw new UnprocessableEntityException(
        "Search must be at most 200 characters",
      );
    const searchWhere: Prisma.TaskWhereInput | undefined = q.search
      ? {
          OR: [
            { title: { contains: q.search, mode: "insensitive" } },
            { description: { contains: q.search, mode: "insensitive" } },
            {
              status: {
                in: Object.values(TaskStatus).filter((x) =>
                  x.toLowerCase().includes(q.search!.toLowerCase()),
                ),
              },
            },
            {
              priority: {
                in: Object.values(TaskPriority).filter((x) =>
                  x.toLowerCase().includes(q.search!.toLowerCase()),
                ),
              },
            },
            {
              creator: {
                OR: [
                  { name: { contains: q.search, mode: "insensitive" } },
                  { email: { contains: q.search, mode: "insensitive" } },
                ],
              },
            },
            {
              assignee: {
                OR: [
                  { name: { contains: q.search, mode: "insensitive" } },
                  { email: { contains: q.search, mode: "insensitive" } },
                ],
              },
            },
            {
              categories: {
                some: {
                  category: {
                    name: { contains: q.search, mode: "insensitive" },
                  },
                },
              },
            },
          ],
        }
      : undefined;
    const where: Prisma.TaskWhereInput = {
      deletedAt: null,
      ...(actor.role === "ADMIN"
        ? {}
        : {
            AND: [
              { OR: [{ creatorId: actor.id }, { assigneeId: actor.id }] },
              ...(searchWhere ? [searchWhere] : []),
            ],
          }),
      ...(status?.length ? { status: { in: status } } : {}),
      ...(priority?.length ? { priority: { in: priority } } : {}),
      ...(q.assigneeId ? { assigneeId: q.assigneeId } : {}),
      ...(categoryIds?.length
        ? { categories: { some: { categoryId: { in: categoryIds } } } }
        : {}),
      ...(q.overdue === "true"
        ? {
            dueDate: { lt: this.todayUtc() },
            status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] },
          }
        : {}),
      ...(q.from || q.to
        ? {
            createdAt: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
      ...(actor.role === "ADMIN" && searchWhere ? searchWhere : {}),
    };
    const sort =
      q.sort === "dueDate"
        ? { dueDate: q.direction === "asc" ? "asc" : "desc" }
        : q.sort === "priority"
          ? { priority: q.direction === "asc" ? "asc" : "desc" }
          : { createdAt: q.direction === "asc" ? "asc" : "desc" };
    const [data, totalItems] = await this.db.$transaction([
      this.db.task.findMany({
        where,
        select: taskSelect,
        orderBy: [
          sort as Prisma.TaskOrderByWithRelationInput,
          { id: q.direction === "asc" ? "asc" : "desc" },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.task.count({ where }),
    ]);
    return {
      data,
      meta: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / pageSize),
      },
    };
  }

  async get(id: string, actor: TaskActor) {
    return this.getVisible(id, actor);
  }

  async update(id: string, actor: TaskActor, version: number, input: TaskData) {
    this.validateTaskInput(input);
    const task = await this.getVisible(id, actor);
    assertCanEditTask(actor, task);
    if (task.status === "CANCELLED")
      throw new ConflictException("Cancelled tasks are read-only");
    if (!Number.isInteger(version) || version !== task.version)
      throw new ConflictException("Task version is stale");
    if (input.assigneeId && !["TODO", "IN_PROGRESS"].includes(task.status))
      throw new ConflictException("Assignment can only change before review");
    const after = await this.db.$transaction(async (tx) => {
      if (input.assigneeId) {
        const user = await tx.user.findFirst({
          where: { id: input.assigneeId, status: "ACTIVE" },
        });
        if (!user)
          throw new UnprocessableEntityException("Assignee must be active");
      }
      if (input.categoryIds) await this.categories(tx, input.categoryIds);
      const prior = this.snapshot(task);
      await this.cas(
        tx,
        id,
        version,
        {},
        {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.assigneeId
            ? { assigneeId: input.assigneeId, status: "TODO" as const }
            : {}),
          ...(input.priority ? { priority: input.priority } : {}),
          ...(input.dueDate !== undefined
            ? { dueDate: input.dueDate ? this.parseDate(input.dueDate) : null }
            : {}),
        },
      );
      if (input.categoryIds) {
        await tx.taskCategory.deleteMany({ where: { taskId: id } });
        await tx.taskCategory.createMany({
          data: input.categoryIds.map((categoryId) => ({
            taskId: id,
            categoryId,
          })),
        });
      }
      const updated = await tx.task.findUniqueOrThrow({
        where: { id },
        select: taskSelect,
      });
      await this.audit(
        tx,
        actor,
        id,
        input.assigneeId && task.assigneeId !== input.assigneeId
          ? "reassigned"
          : "updated",
        prior,
        this.snapshot(updated),
      );
      return updated;
    });
    if (input.assigneeId && task.assigneeId !== input.assigneeId) {
      await this.events.captureBackend(
        "task.reassigned",
        actor.id,
        "TASK",
        id,
        {
          previousAssigneeId: task.assigneeId,
          newAssigneeId: after.assigneeId,
          previousStatus: task.status,
          newStatus: after.status,
        },
      );
    } else {
      await this.events.captureBackend("task.updated", actor.id, "TASK", id, {
        updatedFields: Object.keys(input),
        taskPriority: after.priority,
        newStatus: after.status,
      });
    }
    return after;
  }

  async remove(id: string, actor: TaskActor, version: number, reason?: string) {
    const task = await this.getVisible(id, actor);
    assertCanEditTask(actor, task);
    if (task.status === "CANCELLED" || task.version !== version)
      throw new ConflictException("Task is read-only or version is stale");
    const deleted = await this.db.$transaction(async (tx) => {
      const now = new Date();
      await this.cas(tx, id, version, {}, { deletedAt: now });
      await this.audit(
        tx,
        actor,
        id,
        "deleted",
        this.snapshot(task),
        { deletedAt: now.toISOString() },
        reason,
      );
      return { id, deletedAt: now };
    });
    await this.events.captureBackend("task.deleted", actor.id, "TASK", id, {
      previousStatus: task.status,
      taskPriority: task.priority,
    });
    return deleted;
  }

  async workflow(
    id: string,
    actor: TaskActor,
    version: number,
    action: string,
    reason?: string,
  ) {
    const task = await this.getVisible(id, actor);
    if (task.version !== version)
      throw new ConflictException("Task version is stale");
    const next = transition(task.status, action, actor, task, reason);
    const updated = await this.db.$transaction(async (tx) => {
      await this.cas(
        tx,
        id,
        version,
        { status: task.status },
        { status: next },
      );
      const updated = await tx.task.findUniqueOrThrow({
        where: { id },
        select: taskSelect,
      });
      await this.audit(
        tx,
        actor,
        id,
        action,
        { status: task.status },
        { status: next },
        reason,
      );
      return updated;
    });
    const eventNames: Partial<
      Record<string, Parameters<EventsService["captureBackend"]>[0]>
    > = {
      submit: "task.submitted",
      approve: "task.approved",
      reject: "task.rejected",
      reopen: "task.reopened",
      cancel: "task.cancelled",
    };
    const eventName = eventNames[action];
    if (eventName)
      await this.events.captureBackend(eventName, actor.id, "TASK", id, {
        previousStatus: task.status,
        newStatus: next,
        taskPriority: task.priority,
      });
    return updated;
  }

  async comments(id: string, actor: TaskActor) {
    await this.getVisible(id, actor);
    return this.db.comment.findMany({
      where: { taskId: id },
      include: { author: { select: { id: true, name: true } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  }
  async addComment(id: string, actor: TaskActor, content: string) {
    const task = await this.getVisible(id, actor);
    if (task.status === "CANCELLED")
      throw new ConflictException("Cancelled tasks are read-only");
    if (content.trim().length < 1 || content.length > 2000)
      throw new UnprocessableEntityException(
        "Comment must be 1 to 2000 characters",
      );
    const comment = await this.db.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: { taskId: id, authorId: actor.id, content: content.trim() },
      });
      await tx.auditLog.create({
        data: {
          entityType: AuditEntityType.COMMENT,
          entityId: comment.id,
          taskId: id,
          actorId: actor.id,
          action: "created",
          after: { content: comment.content },
        },
      });
      return comment;
    });
    await this.events.captureBackend(
      "comment.created",
      actor.id,
      "COMMENT",
      comment.id,
      { contentLength: comment.content.length },
    );
    return comment;
  }
  async editComment(id: string, actor: TaskActor, content: string) {
    if (content.trim().length < 1 || content.length > 2000)
      throw new UnprocessableEntityException(
        "Comment must be 1 to 2000 characters",
      );
    const comment = await this.db.comment.findUnique({
      where: { id },
      include: { task: true },
    });
    if (!comment || comment.task.deletedAt)
      throw new NotFoundException("Comment not found");
    assertCanViewTask(actor, comment.task);
    if (comment.task.status === "CANCELLED")
      throw new ConflictException("Cancelled tasks are read-only");
    if (comment.authorId !== actor.id) throw new ForbiddenException();
    if (Date.now() - comment.createdAt.getTime() > 15 * 60_000)
      throw new ForbiddenException(
        "Comments can only be edited within 15 minutes",
      );
    const changedComment = await this.db.$transaction(async (tx) => {
      const changed = await tx.comment.updateMany({
        where: {
          id,
          authorId: actor.id,
          createdAt: { gte: new Date(Date.now() - 15 * 60_000) },
          task: { deletedAt: null, status: { not: "CANCELLED" } },
        },
        data: { content: content.trim(), editedAt: new Date() },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          "Comment edit window or task state changed",
        );
      const after = await tx.comment.findUniqueOrThrow({ where: { id } });
      await tx.auditLog.create({
        data: {
          entityType: AuditEntityType.COMMENT,
          entityId: id,
          taskId: comment.taskId,
          actorId: actor.id,
          action: "updated",
          before: { content: comment.content },
          after: { content: after.content },
        },
      });
      return after;
    });
    await this.events.captureBackend(
      "comment.updated",
      actor.id,
      "COMMENT",
      changedComment.id,
      { contentLength: changedComment.content.length },
    );
    return changedComment;
  }
  async timeline(id: string, actor: TaskActor) {
    await this.getVisible(id, actor);
    const [comments, audit] = await this.db.$transaction([
      this.db.comment.findMany({
        where: { taskId: id },
        include: { author: { select: { id: true, name: true } } },
      }),
      this.db.auditLog.findMany({
        // Comment records are already included as timeline entries above.
        // Their polymorphic audit rows remain stored, but would duplicate the
        // same logical operation when rendered beside the comment itself.
        where: { taskId: id, entityType: AuditEntityType.TASK },
        include: { actor: { select: { id: true, name: true } } },
      }),
    ]);
    return [
      ...comments.map((x) => ({ kind: "comment", at: x.createdAt, item: x })),
      ...audit.map((x) => ({ kind: "audit", at: x.createdAt, item: x })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
  }
  async categoriesList() {
    return this.db.category.findMany({ orderBy: { name: "asc" } });
  }
  async activeUsers() {
    return this.db.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    });
  }
  async createCategory(actor: TaskActor, name: string) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
    if (name.trim().length < 1 || name.length > 100)
      throw new UnprocessableEntityException("Invalid category name");
    return this.db.$transaction(async (tx) => {
      const category = await tx.category.create({
        data: { name: name.trim() },
      });
      await tx.auditLog.create({
        data: {
          entityType: AuditEntityType.CATEGORY,
          entityId: category.id,
          actorId: actor.id,
          action: "created",
          after: { name: category.name },
        },
      });
      return category;
    });
  }
  async updateCategory(actor: TaskActor, id: string, name: string) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
    if (name.trim().length < 1 || name.length > 100)
      throw new UnprocessableEntityException("Invalid category name");
    return this.db.$transaction(async (tx) => {
      const before = await tx.category.findUnique({ where: { id } });
      if (!before) throw new NotFoundException();
      const category = await tx.category.update({
        where: { id },
        data: { name: name.trim() },
      });
      await tx.auditLog.create({
        data: {
          entityType: AuditEntityType.CATEGORY,
          entityId: id,
          actorId: actor.id,
          action: "updated",
          before: { name: before.name },
          after: { name: category.name },
        },
      });
      return category;
    });
  }
  async deleteCategory(actor: TaskActor, id: string) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
    return this.db.$transaction(async (tx) => {
      const before = await tx.category.findUnique({
        where: { id },
        include: { _count: { select: { tasks: true } } },
      });
      if (!before) throw new NotFoundException();
      if (before._count.tasks)
        throw new ConflictException("Category is in use");
      await tx.auditLog.create({
        data: {
          entityType: AuditEntityType.CATEGORY,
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

  private snapshot(task: {
    id: string;
    title: string;
    description: string;
    creatorId: string;
    assigneeId: string;
    status: TaskStatus;
    priority: TaskPriority;
    dueDate: Date | null;
    version: number;
    categories: { categoryId: string }[];
  }) {
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      creatorId: task.creatorId,
      assigneeId: task.assigneeId,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate?.toISOString().slice(0, 10) ?? null,
      version: task.version,
      categoryIds: task.categories.map((x) => x.categoryId),
    };
  }
  private parseDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw new UnprocessableEntityException("dueDate must use YYYY-MM-DD");
    const date = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      throw new UnprocessableEntityException("Invalid calendar date");
    return date;
  }
  private todayUtc() {
    return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  }
}
