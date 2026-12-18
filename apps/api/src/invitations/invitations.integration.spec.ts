import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import test from "node:test";
import { JwtService } from "@nestjs/jwt";
import { NestFactory } from "@nestjs/core";
import type { PrismaClient } from "@prisma/client";
import { AppModule } from "../app.module";

for (const key of [
  "DATABASE_URL",
  "JWT_SECRET",
  "SMTP_HOST",
  "SMTP_PORT",
  "APP_URL",
  "MAILPIT_API_URL",
]) {
  if (!process.env[key])
    throw new Error(`${key} is required for invitation integration tests`);
}

type MailpitMessage = {
  ID: string;
  To: Array<{ Address: string }>;
  Text?: string;
  HTML?: string;
};

async function mailpitMessages(): Promise<MailpitMessage[]> {
  const response = await fetch(
    `${process.env.MAILPIT_API_URL}/api/v1/messages?limit=100`,
  );
  assert.equal(response.ok, true, "Mailpit API must be reachable");
  const body = (await response.json()) as { messages: MailpitMessage[] };
  return body.messages;
}

async function waitForMessage(
  email: string,
  excludedIds: Set<string>,
): Promise<MailpitMessage> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const message = (await mailpitMessages()).find(
      (item) =>
        !excludedIds.has(item.ID) &&
        item.To.some((recipient) => recipient.Address === email),
    );
    if (message) {
      const detailResponse = await fetch(
        `${process.env.MAILPIT_API_URL}/api/v1/message/${encodeURIComponent(message.ID)}`,
      );
      assert.equal(
        detailResponse.ok,
        true,
        "Mailpit message details must be reachable",
      );
      return (await detailResponse.json()) as MailpitMessage;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(`Mailpit did not receive an invitation for ${email}`);
}

function invitationToken(message: MailpitMessage) {
  const content = `${message.Text ?? ""}\n${message.HTML ?? ""}`;
  const match = content.match(/#token=([A-Za-z0-9_-]+)/);
  assert.ok(match, "invitation email should contain a fragment token link");
  return match[1];
}

test("admin invitation email supports single-use employee self-service acceptance", async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  const invitationIds: string[] = [];
  const userIds: string[] = [];
  const mailIds = new Set<string>();
  let baseUrl = "";

  try {
    app.setGlobalPrefix("api/v1");
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address();
    assert.ok(address && typeof address === "object");
    baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
    const prisma = app.get<PrismaClient>("WORKBOARD_PRISMA");
    const admin = await prisma.user.create({
      data: {
        name: "Invitation Integration Admin",
        email: `invite-admin-${randomUUID()}@example.test`,
        passwordHash: "integration-test-hash",
        role: "ADMIN",
        status: "ACTIVE",
      },
    });
    userIds.push(admin.id);
    const employee = await prisma.user.create({
      data: {
        name: "Existing Invitation Employee",
        email: `invite-existing-${randomUUID()}@example.test`,
        passwordHash: "integration-test-hash",
        role: "EMPLOYEE",
        status: "ACTIVE",
      },
    });
    userIds.push(employee.id);
    const adminToken = await app
      .get(JwtService)
      .signAsync(
        { sub: admin.id, sv: admin.sessionVersion },
        { expiresIn: "2h", algorithm: "HS256" },
      );
    const headers = {
      authorization: `Bearer ${adminToken}`,
      "content-type": "application/json",
    };
    const applicantEmail = `invite-employee-${randomUUID()}@example.test`;
    const createResponse = await fetch(`${baseUrl}/invitations`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Invited Employee", email: applicantEmail }),
    });
    assert.equal(createResponse.status, 201);
    const created = (await createResponse.json()) as {
      id: string;
      email: string;
      name: string;
      expiresAt: string;
    };
    invitationIds.push(created.id);
    assert.equal(created.email, applicantEmail);
    assert.equal("token" in created, false);
    assert.equal("tokenHash" in created, false);

    const directoryResponse = await fetch(
      `${baseUrl}/employees/management?search=${encodeURIComponent(applicantEmail)}`,
      { headers },
    );
    assert.equal(directoryResponse.status, 200);
    const directory = (await directoryResponse.json()) as {
      data: Array<{
        id: string;
        name: string;
        email: string;
        recordType: string;
        status: string;
        expiresAt: string;
      }>;
      meta: { totalItems: number };
    };
    assert.equal(directory.meta.totalItems, 1);
    assert.equal(directory.data[0].id, created.id);
    assert.equal(directory.data[0].name, "Invited Employee");
    assert.equal(directory.data[0].email, applicantEmail);
    assert.equal(directory.data[0].recordType, "invitation");
    assert.equal(directory.data[0].status, "INVITED");
    assert.equal(directory.data[0].expiresAt, created.expiresAt);

    const firstEmail = await waitForMessage(applicantEmail, mailIds);
    mailIds.add(firstEmail.ID);
    const firstToken = invitationToken(firstEmail);
    const firstValidation = await fetch(`${baseUrl}/invitations/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: firstToken }),
    });
    assert.equal(firstValidation.status, 200);
    assert.deepEqual(await firstValidation.json(), {
      name: "Invited Employee",
      email: applicantEmail,
      expiresAt: created.expiresAt,
    });

    const resendResponse = await fetch(
      `${baseUrl}/invitations/${created.id}/resend`,
      { method: "POST", headers },
    );
    assert.equal(resendResponse.status, 201);
    const resent = (await resendResponse.json()) as { expiresAt: string };
    assert.ok(Date.parse(resent.expiresAt) > Date.now());
    const secondEmail = await waitForMessage(applicantEmail, mailIds);
    mailIds.add(secondEmail.ID);
    const secondToken = invitationToken(secondEmail);
    assert.notEqual(secondToken, firstToken);

    const oldTokenResponse = await fetch(`${baseUrl}/invitations/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: firstToken }),
    });
    assert.equal(oldTokenResponse.status, 400);

    const employeeToken = await app
      .get(JwtService)
      .signAsync(
        { sub: employee.id, sv: employee.sessionVersion },
        { expiresIn: "2h", algorithm: "HS256" },
      );
    const employeeListResponse = await fetch(`${baseUrl}/invitations`, {
      headers: {
        authorization: `Bearer ${employeeToken}`,
      },
    });
    assert.notEqual(employeeListResponse.status, 200);
    const employeeManagementResponse = await fetch(
      `${baseUrl}/employees/management`,
      { headers: { authorization: `Bearer ${employeeToken}` } },
    );
    assert.equal(employeeManagementResponse.status, 403);

    const acceptResponse = await fetch(`${baseUrl}/invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token: secondToken,
        password: "A secure employee passphrase",
      }),
    });
    assert.equal(acceptResponse.status, 201);
    const accepted = (await acceptResponse.json()) as {
      id: string;
      name: string;
      email: string;
      role: string;
    };
    userIds.push(accepted.id);
    assert.deepEqual(accepted, {
      id: accepted.id,
      name: "Invited Employee",
      email: applicantEmail,
      role: "EMPLOYEE",
    });
    assert.equal("passwordHash" in accepted, false);
    assert.equal("password" in accepted, false);
    assert.equal("token" in accepted, false);

    const replayResponse = await fetch(`${baseUrl}/invitations/accept`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token: secondToken,
        password: "A secure employee passphrase",
      }),
    });
    assert.equal(replayResponse.status, 400);

    const loginResponse = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: applicantEmail,
        password: "A secure employee passphrase",
      }),
    });
    assert.equal(loginResponse.status, 201);
    const loggedIn = (await loginResponse.json()) as {
      user: Record<string, unknown>;
      accessToken: string;
    };
    assert.equal(loggedIn.user.email, applicantEmail);
    assert.equal("passwordHash" in loggedIn.user, false);
    assert.equal("password" in loggedIn.user, false);

    const anotherEmail = `invite-revoked-${randomUUID()}@example.test`;
    const revokeCreateResponse = await fetch(`${baseUrl}/invitations`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Revoked Employee", email: anotherEmail }),
    });
    assert.equal(revokeCreateResponse.status, 201);
    const revokeInvite = (await revokeCreateResponse.json()) as { id: string };
    invitationIds.push(revokeInvite.id);
    const thirdEmail = await waitForMessage(anotherEmail, mailIds);
    mailIds.add(thirdEmail.ID);
    const revokedToken = invitationToken(thirdEmail);
    const revokeResponse = await fetch(
      `${baseUrl}/invitations/${revokeInvite.id}/revoke`,
      { method: "POST", headers },
    );
    assert.equal(revokeResponse.status, 201);
    const revokedValidation = await fetch(`${baseUrl}/invitations/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: revokedToken }),
    });
    assert.equal(revokedValidation.status, 400);

    const invitationRows = await prisma.invitation.findMany({
      where: { id: { in: invitationIds } },
      select: { id: true, tokenHash: true, acceptedAt: true, revokedAt: true },
    });
    const submittedTokens = [firstToken, secondToken, revokedToken];
    assert.ok(
      invitationRows.every(
        (row) =>
          row.tokenHash.length === 64 &&
          submittedTokens.every((token) => row.tokenHash !== token),
      ),
    );
    assert.equal(
      invitationRows.find((row) => row.id === created.id)?.tokenHash,
      createHash("sha256").update(secondToken).digest("hex"),
    );
    assert.equal(
      invitationRows.find((row) => row.id === revokeInvite.id)?.tokenHash,
      createHash("sha256").update(revokedToken).digest("hex"),
    );
    const relatedAudit = await prisma.auditLog.findMany({
      where: {
        entityId: { in: [...invitationIds, ...userIds] },
      },
      select: { before: true, after: true, reason: true },
    });
    const auditJson = JSON.stringify(relatedAudit);
    for (const secret of [
      firstToken,
      secondToken,
      revokedToken,
      "A secure employee passphrase",
    ])
      assert.equal(auditJson.includes(secret), false);
  } finally {
    // Audit logs are append-only and actor references are restrictive. The
    // fixtures remain in the dedicated integration-test database.
    await Promise.all(
      [...mailIds].map((id) =>
        fetch(
          `${process.env.MAILPIT_API_URL}/api/v1/messages/${encodeURIComponent(id)}`,
          {
            method: "DELETE",
          },
        ).catch(() => undefined),
      ),
    );
    await app.close();
  }
});
