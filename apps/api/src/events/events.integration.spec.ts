import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import { EventsStore } from "./events.store";
import { NewEvent } from "./events.types";

test(
  "MongoDB stores, deduplicates, indexes, and filters events",
  { skip: !process.env.MONGODB_URI },
  async () => {
    const eventId = "1dfb34d6-c721-49ab-bcc0-85b01aa35953";
    const event: NewEvent = {
      eventId,
      schemaVersion: 1,
      eventName: "task.approved",
      source: "BACKEND",
      actorId: "3f7b7c21-c3f2-4e18-b8ad-3c8fd574ef26",
      entityType: "TASK",
      entityId: "707f523c-c085-45ef-944c-e94437f7cbbd",
      metadata: {
        previousStatus: "IN_REVIEW",
        newStatus: "DONE",
        taskPriority: "HIGH",
      },
      occurredAt: new Date(),
      receivedAt: new Date(),
    };
    const store = new EventsStore();
    const cleanup = await mongoose
      .createConnection(process.env.MONGODB_URI!)
      .asPromise();
    try {
      await cleanup.collection("events").deleteOne({ eventId });
      await store.insertOnce(event);
      await store.insertOnce({ ...event, metadata: { unexpected: true } });
      const result = await store.list({
        eventName: "task.approved",
        source: "BACKEND",
        actorId: event.actorId,
        entityType: "TASK",
        entityId: event.entityId,
        page: 1,
        pageSize: 10,
      });
      assert.equal(result.meta.totalItems, 1);
      assert.equal(result.data[0].eventId, eventId);
      assert.equal(result.data[0].metadata.newStatus, "DONE");

      const searchedByEntity = await store.list({
        search: event.entityId,
        page: 1,
        pageSize: 10,
      });
      assert.equal(searchedByEntity.meta.totalItems, 1);
      const metadataIsNotSearchable = await store.list({
        search: "DONE",
        page: 1,
        pageSize: 10,
      });
      assert.equal(metadataIsNotSearchable.meta.totalItems, 0);
    } finally {
      await cleanup.collection("events").deleteOne({ eventId });
      await Promise.all([cleanup.close(), store.close()]);
    }
  },
);
