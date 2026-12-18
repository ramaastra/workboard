import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { Actor } from "../auth";
import { hashEmployeePassword } from "../employees/password-hasher";
import { InvitationMailer } from "./invitation-mailer.service";
import {
  validateInvitationAcceptance,
  validateInvitationId,
  validateInvitationInput,
  validateInvitationToken,
} from "./invitations.validation";

const lifetimeMs = 24 * 60 * 60 * 1000;
const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

@Injectable()
export class InvitationsService {
  private readonly attempts = new Map<string, number[]>();

  constructor(
    private readonly db: PrismaClient,
    private readonly mailer: InvitationMailer,
  ) {}

  private requireAdmin(actor: Actor) {
    if (actor.role !== "ADMIN") throw new ForbiddenException();
  }

  private limit(key: string, max: number) {
    const now = Date.now();
    const recent = (this.attempts.get(key) ?? []).filter(
      (time) => now - time < 60_000,
    );
    if (recent.length >= max)
      throw new HttpException("Try again later", HttpStatus.TOO_MANY_REQUESTS);
    recent.push(now);
    this.attempts.set(key, recent);
    if (this.attempts.size > 5000) this.attempts.clear();
  }

  private async deliver(
    id: string,
    email: string,
    name: string,
    token: string,
  ) {
    try {
      await this.mailer.sendInvitation(email, name, token);
    } catch {
      await this.db.$transaction(async (tx) => {
        const invitation = await tx.invitation.findUnique({ where: { id } });
        if (!invitation) return;
        const revokedAt = new Date();
        const result = await tx.invitation.updateMany({
          where: { id, acceptedAt: null, revokedAt: null },
          data: { revokedAt },
        });
        if (result.count === 1)
          await tx.auditLog.create({
            data: {
              entityType: "INVITATION",
              entityId: id,
              actorId: invitation.invitedById,
              action: "delivery_failed",
              before: { status: "pending" },
              after: { status: "revoked", reason: "delivery_failed" },
            },
          });
      });
      throw new ServiceUnavailableException(
        "Invitation email could not be sent",
      );
    }
  }

  async create(actor: Actor, value: unknown) {
    this.requireAdmin(actor);
    this.limit(`admin:${actor.id}`, 20);
    const input = validateInvitationInput(value);
    const existing = await this.db.user.findFirst({
      where: { email: { equals: input.email, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing)
      throw new ConflictException("An employee already uses this email");
    const pending = await this.db.invitation.findFirst({
      where: {
        email: { equals: input.email, mode: "insensitive" },
        acceptedAt: null,
        revokedAt: null,
      },
    });
    if (pending && pending.expiresAt > new Date())
      throw new ConflictException(
        "A pending invitation already exists for this email",
      );
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + lifetimeMs);
    const invitation = await this.db.$transaction(async (tx) => {
      if (pending) {
        const revokedAt = new Date();
        const revoked = await tx.invitation.updateMany({
          where: {
            id: pending.id,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { lte: revokedAt },
          },
          data: { revokedAt },
        });
        if (revoked.count !== 1)
          throw new ConflictException(
            "A pending invitation already exists for this email",
          );
        await tx.auditLog.create({
          data: {
            entityType: "INVITATION",
            entityId: pending.id,
            actorId: actor.id,
            action: "expired",
            before: { status: "pending" },
            after: { status: "revoked", reason: "expired" },
          },
        });
      }
      const row = await tx.invitation.create({
        data: {
          ...input,
          tokenHash: sha256(token),
          expiresAt,
          invitedById: actor.id,
        },
        select: { id: true, name: true, email: true, expiresAt: true },
      });
      await tx.auditLog.create({
        data: {
          entityType: "INVITATION",
          entityId: row.id,
          actorId: actor.id,
          action: "created",
          after: {
            name: row.name,
            email: row.email,
            expiresAt: row.expiresAt.toISOString(),
          },
        },
      });
      return row;
    });
    await this.deliver(invitation.id, invitation.email, invitation.name, token);
    return invitation;
  }

  async list(actor: Actor) {
    this.requireAdmin(actor);
    const rows = await this.db.invitation.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        name: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      status: row.acceptedAt
        ? "accepted"
        : row.revokedAt
          ? "revoked"
          : row.expiresAt <= new Date()
            ? "expired"
            : "pending",
    }));
  }

  async get(actor: Actor, id: string) {
    this.requireAdmin(actor);
    validateInvitationId(id);
    const row = await this.db.invitation.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
    if (!row) throw new NotFoundException("Invitation not found");
    return {
      ...row,
      status: row.acceptedAt
        ? "accepted"
        : row.revokedAt
          ? "revoked"
          : row.expiresAt <= new Date()
            ? "expired"
            : "pending",
    };
  }

  async resend(actor: Actor, id: string) {
    this.requireAdmin(actor);
    validateInvitationId(id);
    this.limit(`admin:${actor.id}`, 20);
    const current = await this.db.invitation.findUnique({ where: { id } });
    if (!current || current.acceptedAt || current.revokedAt)
      throw new BadRequestException("Invitation cannot be resent");
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + lifetimeMs);
    const updated = await this.db.$transaction(async (tx) => {
      const result = await tx.invitation.updateMany({
        where: {
          id,
          acceptedAt: null,
          revokedAt: null,
          tokenHash: current.tokenHash,
        },
        data: { tokenHash: sha256(token), expiresAt },
      });
      if (result.count !== 1)
        throw new BadRequestException("Invitation cannot be resent");
      await tx.auditLog.create({
        data: {
          entityType: "INVITATION",
          entityId: id,
          actorId: actor.id,
          action: "resent",
          before: { expiresAt: current.expiresAt.toISOString() },
          after: { expiresAt: expiresAt.toISOString() },
        },
      });
      return tx.invitation.findUniqueOrThrow({
        where: { id },
        select: { id: true, email: true, name: true, expiresAt: true },
      });
    });
    await this.deliver(id, updated.email, updated.name, token);
    return updated;
  }

  async revoke(actor: Actor, id: string) {
    this.requireAdmin(actor);
    validateInvitationId(id);
    const result = await this.db.$transaction(async (tx) => {
      const row = await tx.invitation.findUnique({ where: { id } });
      if (!row || row.acceptedAt || row.revokedAt)
        throw new BadRequestException("Invitation cannot be revoked");
      const revokedAt = new Date();
      const changed = await tx.invitation.updateMany({
        where: { id, acceptedAt: null, revokedAt: null },
        data: { revokedAt },
      });
      if (changed.count !== 1)
        throw new BadRequestException("Invitation cannot be revoked");
      await tx.auditLog.create({
        data: {
          entityType: "INVITATION",
          entityId: id,
          actorId: actor.id,
          action: "revoked",
          before: { status: "pending" },
          after: { status: "revoked", revokedAt: revokedAt.toISOString() },
        },
      });
      return { id, revokedAt };
    });
    return result;
  }

  async validate(value: unknown) {
    const token = validateInvitationToken(value);
    this.limit("public:validate", 60);
    const key = sha256(token);
    this.limit(`token:${key}`, 12);
    const invitation = await this.db.invitation.findUnique({
      where: { tokenHash: key },
      select: {
        name: true,
        email: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
      },
    });
    if (
      !invitation ||
      invitation.acceptedAt ||
      invitation.revokedAt ||
      invitation.expiresAt <= new Date()
    )
      throw new BadRequestException("Invitation is invalid or expired");
    return {
      name: invitation.name,
      email: invitation.email,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  async accept(value: unknown) {
    const { token, password } = validateInvitationAcceptance(value);
    this.limit("public:accept", 60);
    const tokenHash = sha256(token);
    this.limit(`token:${tokenHash}`, 12);
    const passwordHash = await hashEmployeePassword(password);
    try {
      return await this.db.$transaction(async (tx) => {
        const invitation = await tx.invitation.findUnique({
          where: { tokenHash },
        });
        if (
          !invitation ||
          invitation.acceptedAt ||
          invitation.revokedAt ||
          invitation.expiresAt <= new Date()
        )
          throw new BadRequestException("Invitation is invalid or expired");
        const existing = await tx.user.findFirst({
          where: { email: { equals: invitation.email, mode: "insensitive" } },
          select: { id: true },
        });
        if (existing)
          throw new ConflictException("An employee already uses this email");
        const changed = await tx.invitation.updateMany({
          where: {
            id: invitation.id,
            tokenHash,
            acceptedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { acceptedAt: new Date() },
        });
        if (changed.count !== 1)
          throw new BadRequestException("Invitation is invalid or expired");
        const user = await tx.user.create({
          data: {
            name: invitation.name,
            email: invitation.email,
            passwordHash,
            role: "EMPLOYEE",
            status: "ACTIVE",
          },
          select: { id: true, name: true, email: true, role: true },
        });
        await tx.auditLog.createMany({
          data: [
            {
              entityType: "INVITATION",
              entityId: invitation.id,
              action: "accepted",
              before: { status: "pending" },
              after: { status: "accepted", userId: user.id },
            },
            {
              entityType: "USER",
              entityId: user.id,
              action: "created",
              after: {
                name: user.name,
                email: user.email,
                role: user.role,
                status: "ACTIVE",
              },
            },
          ],
        });
        return user;
      });
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof ConflictException
      )
        throw error;
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
      )
        throw new ConflictException("An employee already uses this email");
      throw error;
    }
  }
}
