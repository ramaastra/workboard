import { UnprocessableEntityException } from "@nestjs/common";

const allowedKeys = [
  "page",
  "pageSize",
  "search",
  "usage",
  "sort",
  "direction",
];
const sortFields = ["name", "createdAt", "taskCount"] as const;

export function parseCategoryListQuery(
  query: Record<string, string | undefined>,
) {
  if (Object.keys(query).some((key) => !allowedKeys.includes(key)))
    throw new UnprocessableEntityException("Unexpected category list filter");

  const page = query.page === undefined ? 1 : Number(query.page);
  const pageSize = query.pageSize === undefined ? 20 : Number(query.pageSize);
  const search = query.search?.trim();
  const usage = query.usage ?? "all";
  const sort = query.sort ?? "name";
  const direction = (query.direction ?? "asc") as "asc" | "desc";

  if (!Number.isInteger(page) || page < 1 || page > 100_000)
    throw new UnprocessableEntityException("Invalid page");
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
    throw new UnprocessableEntityException(
      "Page size must be between 1 and 100",
    );
  if (search && search.length > 100)
    throw new UnprocessableEntityException(
      "Search must be at most 100 characters",
    );
  if (!["all", "used", "unused"].includes(usage))
    throw new UnprocessableEntityException("Invalid category usage filter");
  if (!sortFields.includes(sort as (typeof sortFields)[number]))
    throw new UnprocessableEntityException("Invalid category sort field");
  if (direction !== "asc" && direction !== "desc")
    throw new UnprocessableEntityException("Invalid sort direction");

  return {
    page,
    pageSize,
    ...(search ? { search } : {}),
    usage: usage as "all" | "used" | "unused",
    sort: sort as (typeof sortFields)[number],
    direction,
  };
}
