import { UnprocessableEntityException } from "@nestjs/common";

export type CreateEmployeeInput = {
  name: string;
  email: string;
  password: string;
};

const acceptedFields = ["name", "email", "password"];

export function validateCreateEmployeeInput(
  value: unknown,
): CreateEmployeeInput {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new UnprocessableEntityException("Employee details are required");
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !acceptedFields.includes(key)))
    throw new UnprocessableEntityException("Unexpected employee fields");
  if (
    typeof input.name !== "string" ||
    typeof input.email !== "string" ||
    typeof input.password !== "string"
  )
    throw new UnprocessableEntityException(
      "Name, email, and password are required",
    );

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const passwordLength = Array.from(input.password).length;
  if (!name || Array.from(name).length > 150)
    throw new UnprocessableEntityException("Name must be 1 to 150 characters");
  if (email.length > 320 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email))
    throw new UnprocessableEntityException("Enter a valid work email address");
  if (passwordLength < 15 || passwordLength > 256)
    throw new UnprocessableEntityException(
      "Password must be 15 to 256 characters",
    );

  return { name, email, password: input.password };
}

export function parseEmployeeListQuery(
  query: Record<string, string | undefined>,
) {
  if (
    Object.keys(query).some(
      (key) => !["page", "pageSize", "search"].includes(key),
    )
  )
    throw new UnprocessableEntityException("Unexpected employee list filter");
  const page = query.page === undefined ? 1 : Number(query.page);
  const pageSize = query.pageSize === undefined ? 20 : Number(query.pageSize);
  const search = query.search?.trim();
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
  return { page, pageSize, ...(search ? { search } : {}) };
}
