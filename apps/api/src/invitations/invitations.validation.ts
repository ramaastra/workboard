import { BadRequestException } from "@nestjs/common";

export type InvitationInput = { name: string; email: string };
export type InvitationAcceptanceInput = {
  token: string;
  password: string;
};

export function validateInvitationInput(value: unknown): InvitationInput {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Invitation details are required");
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["name", "email"].includes(key)))
    throw new BadRequestException("Unexpected invitation fields");
  if (typeof input.name !== "string" || typeof input.email !== "string")
    throw new BadRequestException("Name and email are required");

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || Array.from(name).length > 150)
    throw new BadRequestException("Name must be 1 to 150 characters");
  if (email.length > 320 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email))
    throw new BadRequestException("Enter a valid work email address");
  return { name, email };
}

export function validateInvitationToken(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Invitation token is required");
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => key !== "token"))
    throw new BadRequestException("Unexpected invitation fields");
  if (
    typeof input.token !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(input.token)
  )
    throw new BadRequestException("Invitation token is invalid or expired");
  return input.token;
}

export function validateInvitationAcceptance(
  value: unknown,
): InvitationAcceptanceInput {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Invitation acceptance details are required");
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["token", "password"].includes(key)))
    throw new BadRequestException("Unexpected invitation fields");
  const token = validateInvitationToken({ token: input.token });
  if (typeof input.password !== "string")
    throw new BadRequestException("Password is required");
  const length = Array.from(input.password).length;
  if (length < 15 || length > 256)
    throw new BadRequestException("Password must be 15 to 256 characters");
  return { token, password: input.password };
}

export function validateInvitationId(value: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new BadRequestException("Invitation not found");
}
