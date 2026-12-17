import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { JwtService } from "@nestjs/jwt";
import { NestFactory } from "@nestjs/core";
import mongoose from "mongoose";
import { AppModule } from "../app.module";
import { PrismaService } from "../prisma.service";

const hasIntegrationConfig = Boolean(
  process.env.DATABASE_URL && process.env.MONGODB_URI && process.env.JWT_SECRET,
);

test(
  "authenticated event ingestion and admin listing work over HTTP",
  { skip: !hasIntegrationConfig },
  async () => {
    const app = await NestFactory.create(AppModule, { logger: false });
    const eventIds = [randomUUID()];
    let cleanupMongo: mongoose.Connection | undefined;
    let adminId: string | undefined;
    let employeeId: string | undefined;

    try {
      app.setGlobalPrefix("api/v1");
      await app.listen(0, "127.0.0.1");
      const address = app.getHttpServer().address();
      assert.ok(address && typeof address === "object");
      const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
      const db = app.get(PrismaService);
      const jwt = app.get(JwtService);
      cleanupMongo = await mongoose
        .createConnection(process.env.MONGODB_URI!, {
          serverSelectionTimeoutMS: 2_000,
        })
        .asPromise();

      const admin = await db.user.create({
        data: {
          name: "Event Integration Admin",
          email: `event-admin-${randomUUID()}@example.test`,
          passwordHash: "integration-test-hash",
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
      adminId = admin.id;
      const employee = await db.user.create({
        data: {
          name: "Event Integration Employee",
          email: `event-employee-${randomUUID()}@example.test`,
          passwordHash: "integration-test-hash",
          role: "EMPLOYEE",
          status: "ACTIVE",
        },
      });
      employeeId = employee.id;

      const tokenFor = (id: string) =>
        jwt.signAsync(
          { sub: id, sv: 1 },
          { expiresIn: "2h", algorithm: "HS256" },
        );
      const [adminToken, employeeToken] = await Promise.all([
        tokenFor(admin.id),
        tokenFor(employee.id),
      ]);
      const eventId = eventIds[0];
      const eventBody = {
        eventId,
        schemaVersion: 1,
        eventName: "task.searched",
        metadata: {
          searchLength: 7,
          matchedCount: 3,
          activeFilters: ["status"],
          selectedView: "ALL_TASKS",
        },
        occurredAt: new Date().toISOString(),
      };

      const unauthenticatedIngestion = await fetch(`${baseUrl}/events`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(eventBody),
      });
      assert.equal(unauthenticatedIngestion.status, 401);

      const postEvent = (token: string, body: object) =>
        fetch(`${baseUrl}/events`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });

      const firstIngestion = await postEvent(employeeToken, eventBody);
      assert.equal(firstIngestion.status, 201);
      const duplicateIngestion = await postEvent(employeeToken, eventBody);
      assert.equal(duplicateIngestion.status, 201);

      const adminListing = await fetch(
        `${baseUrl}/events?eventName=task.searched&actorId=${employee.id}&pageSize=100`,
        { headers: { authorization: `Bearer ${adminToken}` } },
      );
      assert.equal(adminListing.status, 200);
      const listed = (await adminListing.json()) as {
        data: Array<{
          eventId: string;
          actorId: string;
          source: string;
          metadata: Record<string, unknown>;
        }>;
        meta: { totalItems: number };
      };
      assert.equal(listed.meta.totalItems, 1);
      assert.equal(listed.data[0].eventId, eventId);
      assert.equal(listed.data[0].actorId, employee.id);
      assert.equal(listed.data[0].source, "FRONTEND");
      assert.equal(listed.data[0].metadata.matchedCount, 3);

      const employeeListing = await fetch(`${baseUrl}/events`, {
        headers: { authorization: `Bearer ${employeeToken}` },
      });
      assert.equal(employeeListing.status, 403);
    } finally {
      if (cleanupMongo) {
        await cleanupMongo
          .collection("events")
          .deleteMany({ eventId: { $in: eventIds } });
        await cleanupMongo.close();
      }
      if (adminId || employeeId) {
        const db = app.get(PrismaService);
        await db.user.deleteMany({
          where: {
            id: { in: [adminId, employeeId].filter(Boolean) as string[] },
          },
        });
      }
      await app.close();
    }
  },
);
