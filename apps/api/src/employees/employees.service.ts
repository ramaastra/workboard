import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Prisma, type PrismaClient } from "@prisma/client";
import type { Actor } from "../auth";
import {
  parseEmployeeListQuery,
  validateCreateEmployeeInput,
} from "./employees.validation";

export type PasswordHasher = (password: string) => Promise<string>;

const directorySelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

@Injectable()
export class EmployeesService {
  constructor(
    private readonly db: PrismaClient,
    private readonly hashPassword: PasswordHasher,
  ) {}

  async create(actor: Actor, rawInput: unknown) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
    const input = validateCreateEmployeeInput(rawInput);
    const passwordHash = await this.hashPassword(input.password);
    try {
      return await this.db.$transaction(async (tx) => {
        const existing = await tx.user.findFirst({
          where: { email: { equals: input.email, mode: "insensitive" } },
          select: { id: true },
        });
        if (existing)
          throw new ConflictException(
            "An employee with this email already exists",
          );

        const employee = await tx.user.create({
          data: {
            name: input.name,
            email: input.email,
            passwordHash,
            role: "EMPLOYEE",
            status: "ACTIVE",
          },
          select: directorySelect,
        });
        await tx.auditLog.create({
          data: {
            entityType: "USER",
            entityId: employee.id,
            actorId: actor.id,
            action: "created",
            after: {
              name: employee.name,
              email: employee.email,
              role: employee.role,
              status: "ACTIVE",
            },
          },
        });
        return employee;
      });
    } catch (error) {
      if (
        error instanceof ConflictException ||
        (typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2002")
      )
        throw new ConflictException(
          "An employee with this email already exists",
        );
      throw error;
    }
  }

  async list(query: Record<string, string | undefined>) {
    const { page, pageSize, search, role, status, sort, direction } =
      parseEmployeeListQuery(query);
    if (status && status !== "ACTIVE")
      throw new UnprocessableEntityException(
        "Only active employees are available in the directory",
      );
    const where = {
      status: "ACTIVE" as const,
      ...(role ? { role } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [data, totalItems] = await this.db.$transaction([
      this.db.user.findMany({
        where,
        select: { ...directorySelect, status: true },
        orderBy: [{ [sort]: direction }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.user.count({ where }),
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

  async listManagement(
    actor: Actor,
    query: Record<string, string | undefined>,
  ) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
    const { page, pageSize, search, role, status, sort, direction } =
      parseEmployeeListQuery(query);
    const sortColumn = {
      name: '"name"',
      email: '"email"',
      role: '"role"',
      createdAt: '"createdAt"',
    }[sort];
    const order = direction === "asc" ? "ASC" : "DESC";
    const dataQuery = Prisma.sql`
      WITH directory AS (
        SELECT
          u."id", u."name", u."email", u."role"::text AS "role",
          u."status"::text AS "status",
          u."createdAt", 'employee'::text AS "recordType",
          NULL::timestamptz AS "expiresAt"
        FROM "User" u
        WHERE u."status" = 'ACTIVE'
        UNION ALL
        SELECT
          i."id", i."name", i."email", 'EMPLOYEE'::text AS "role",
          CASE WHEN i."expiresAt" <= NOW() THEN 'EXPIRED' ELSE 'INVITED' END AS "status",
          i."createdAt", 'invitation'::text AS "recordType", i."expiresAt"
        FROM "Invitation" i
        WHERE i."acceptedAt" IS NULL AND i."revokedAt" IS NULL
      )
      SELECT * FROM directory
      WHERE (${role ?? null}::text IS NULL OR "role" = ${role ?? null})
        AND (${status ?? null}::text IS NULL OR "status" = ${status ?? null})
        AND (${search ?? null}::text IS NULL OR position(lower(${search ?? null}) in lower("name")) > 0 OR position(lower(${search ?? null}) in lower("email")) > 0)
      ORDER BY ${Prisma.raw(sortColumn)} ${Prisma.raw(order)}, "id" ASC
      OFFSET ${(page - 1) * pageSize}
      LIMIT ${pageSize}
    `;
    const countQuery = Prisma.sql`
      WITH directory AS (
        SELECT u."name", u."email", u."role"::text AS "role",
          u."status"::text AS "status"
        FROM "User" u WHERE u."status" = 'ACTIVE'
        UNION ALL
        SELECT i."name", i."email", 'EMPLOYEE'::text AS "role",
          CASE WHEN i."expiresAt" <= NOW() THEN 'EXPIRED' ELSE 'INVITED' END AS "status"
        FROM "Invitation" i
        WHERE i."acceptedAt" IS NULL AND i."revokedAt" IS NULL
      )
      SELECT COUNT(*)::int AS "totalItems" FROM directory
      WHERE (${role ?? null}::text IS NULL OR "role" = ${role ?? null})
        AND (${status ?? null}::text IS NULL OR "status" = ${status ?? null})
        AND (${search ?? null}::text IS NULL OR position(lower(${search ?? null}) in lower("name")) > 0 OR position(lower(${search ?? null}) in lower("email")) > 0)
    `;
    type ManagementRow = {
      id: string;
      name: string;
      email: string;
      role: "ADMIN" | "EMPLOYEE";
      status: "ACTIVE" | "INVITED" | "EXPIRED" | "INACTIVE";
      createdAt: Date;
      recordType: "employee" | "invitation";
      expiresAt: Date | null;
    };
    const [data, counts] = await this.db.$transaction([
      this.db.$queryRaw<ManagementRow[]>(dataQuery),
      this.db.$queryRaw<Array<{ totalItems: number }>>(countQuery),
    ]);
    const totalItems = counts[0]?.totalItems ?? 0;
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

  async get(id: string) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw new UnprocessableEntityException("Invalid employee ID");
    const employee = await this.db.user.findFirst({
      where: { id, status: "ACTIVE" },
      select: { ...directorySelect, status: true },
    });
    if (!employee) throw new NotFoundException("Employee not found");
    return employee;
  }
}
