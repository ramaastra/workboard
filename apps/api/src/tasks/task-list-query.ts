import { UnprocessableEntityException } from "@nestjs/common";
import { TaskPriority, TaskStatus } from "@prisma/client";

const allowedKeys = [
  "page",
  "pageSize",
  "search",
  "view",
  "status",
  "priority",
  "categoryIds",
  "assigneeId",
  "creatorId",
  "assigneeNames",
  "creatorNames",
  "title",
  "dueOperator",
  "dueDate",
  "dueFrom",
  "dueTo",
  "createdFrom",
  "createdTo",
  "from",
  "to",
  "overdue",
  "sort",
  "direction",
];
const views = [
  "All tasks",
  "Assigned to me",
  "Created by me",
  "Awaiting review",
  "Overdue",
  "All company tasks",
];
const sorts = [
  "createdAt",
  "dueDate",
  "priority",
  "title",
  "status",
  "assignee",
  "creator",
] as const;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseCsv<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  field: string,
) {
  if (!value) return [] as T[];
  const values = [...new Set(value.split(",").filter(Boolean))];
  if (
    values.length > allowed.length ||
    values.some((item) => !allowed.includes(item as T))
  )
    throw new UnprocessableEntityException(`Invalid ${field} filter`);
  return values as T[];
}

function parseNames(value: string | undefined, field: string) {
  if (!value) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new UnprocessableEntityException(`Invalid ${field} filter`);
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length > 20 ||
    parsed.some(
      (name) => typeof name !== "string" || !name.trim() || name.length > 150,
    )
  )
    throw new UnprocessableEntityException(`Invalid ${field} filter`);
  return [...new Set(parsed.map((name: string) => name.trim()))];
}

function validateDate(
  value: string | undefined,
  field: string,
  allowTimestamp = false,
) {
  if (value === undefined) return undefined;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const timestamp =
    allowTimestamp &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value);
  const date = new Date(value);
  if (
    (!dateOnly && !timestamp) ||
    Number.isNaN(date.getTime()) ||
    (dateOnly && date.toISOString().slice(0, 10) !== value)
  )
    throw new UnprocessableEntityException(`Invalid ${field} date`);
  return value;
}

export function parseTaskListQuery(query: Record<string, string | undefined>) {
  if (Object.keys(query).some((key) => !allowedKeys.includes(key)))
    throw new UnprocessableEntityException("Unexpected task list filter");
  const page = query.page === undefined ? 1 : Number(query.page);
  const pageSize = query.pageSize === undefined ? 20 : Number(query.pageSize);
  const search = query.search?.trim();
  const view = query.view ?? "All tasks";
  const sort = query.sort ?? "createdAt";
  const direction = (query.direction ?? "desc") as "asc" | "desc";
  if (!Number.isInteger(page) || page < 1 || page > 100_000)
    throw new UnprocessableEntityException("Invalid page");
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
    throw new UnprocessableEntityException(
      "Page size must be between 1 and 100",
    );
  if (search && search.length > 200)
    throw new UnprocessableEntityException(
      "Search must be at most 200 characters",
    );
  if (!views.includes(view))
    throw new UnprocessableEntityException("Invalid task view");
  if (!sorts.includes(sort as (typeof sorts)[number]))
    throw new UnprocessableEntityException("Invalid task sort field");
  if (direction !== "asc" && direction !== "desc")
    throw new UnprocessableEntityException("Invalid sort direction");
  if (
    query.overdue !== undefined &&
    query.overdue !== "true" &&
    query.overdue !== "false"
  )
    throw new UnprocessableEntityException("Invalid overdue filter");
  const categoryIds = query.categoryIds?.split(",").filter(Boolean) ?? [];
  const ids = [query.assigneeId, query.creatorId, ...categoryIds].filter(
    (id): id is string => Boolean(id),
  );
  if (ids.some((id) => !uuidPattern.test(id)))
    throw new UnprocessableEntityException("Invalid task list ID filter");
  const dueOperator = query.dueOperator ?? "on";
  if (
    query.dueDate !== undefined &&
    !["on", "before", "after"].includes(dueOperator)
  )
    throw new UnprocessableEntityException("Invalid due date operator");
  const dueDate = validateDate(query.dueDate, "due");
  const dueFrom = validateDate(query.dueFrom, "due from");
  const dueTo = validateDate(query.dueTo, "due to");
  const createdFrom = validateDate(
    query.createdFrom ?? query.from,
    "created from",
    true,
  );
  const createdTo = validateDate(
    query.createdTo ?? query.to,
    "created to",
    true,
  );
  if (dueFrom && dueTo && dueFrom > dueTo)
    throw new UnprocessableEntityException("Due date start must be before end");
  if (createdFrom && createdTo && createdFrom > createdTo)
    throw new UnprocessableEntityException(
      "Created date start must be before end",
    );
  if (
    query.title &&
    (query.title.trim().length === 0 || query.title.length > 150)
  )
    throw new UnprocessableEntityException("Task title filter is invalid");
  return {
    page,
    pageSize,
    ...(search ? { search } : {}),
    view,
    status: parseCsv(query.status, Object.values(TaskStatus), "status"),
    priority: parseCsv(query.priority, Object.values(TaskPriority), "priority"),
    categoryIds,
    ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
    ...(query.creatorId ? { creatorId: query.creatorId } : {}),
    assigneeNames: parseNames(query.assigneeNames, "assignee"),
    creatorNames: parseNames(query.creatorNames, "creator"),
    ...(query.title ? { title: query.title.trim() } : {}),
    ...(dueDate
      ? { dueOperator: dueOperator as "on" | "before" | "after", dueDate }
      : {}),
    ...(dueFrom ? { dueFrom } : {}),
    ...(dueTo ? { dueTo } : {}),
    ...(createdFrom ? { createdFrom } : {}),
    ...(createdTo ? { createdTo } : {}),
    overdue: query.overdue === "true" || view === "Overdue",
    sort: sort as (typeof sorts)[number],
    direction,
  };
}
