import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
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
    const { page, pageSize, search } = parseEmployeeListQuery(query);
    const where = {
      status: "ACTIVE" as const,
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
        select: directorySelect,
        orderBy: [{ name: "asc" }, { id: "asc" }],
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
