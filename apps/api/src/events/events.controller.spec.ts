import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { HttpException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { EventsController } from "./events.controller";
import { EventsModule } from "./events.module";
import { EventsService } from "./events.service";

test("Nest injects EventsService into EventsController", async () => {
  const app = await NestFactory.createApplicationContext(EventsModule, {
    logger: false,
  });
  try {
    const controller = app.get(EventsController) as unknown as {
      events?: { capture?: unknown; list?: unknown };
    };
    assert.equal(typeof controller.events?.capture, "function");
    assert.equal(typeof controller.events?.list, "function");
  } finally {
    await app.close();
  }
});

test("event ingestion keeps its 60-per-minute HTTP 429 limit", async () => {
  const controller = new EventsController({
    capture: async () => true,
    list: async () => ({
      data: [],
      meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 },
    }),
  } as unknown as EventsService);
  const actor = { id: randomUUID(), role: "EMPLOYEE" as const };
  const createBody = () => ({
    eventId: randomUUID(),
    schemaVersion: 1,
    eventName: "task.searched",
    metadata: { searchLength: 1, matchedCount: 0 },
    occurredAt: new Date().toISOString(),
  });

  for (let request = 0; request < 60; request += 1)
    await controller.ingest(actor, createBody());

  await assert.rejects(
    controller.ingest(actor, createBody()),
    (error: unknown) => {
      assert.ok(error instanceof HttpException);
      assert.equal(error.getStatus(), 429);
      return true;
    },
  );
});
