import { Injectable, OnModuleDestroy } from "@nestjs/common";
import mongoose, { Connection, Model, Schema } from "mongoose";
import {
  backendEventNames,
  EventName,
  EventSource,
  frontendEventNames,
  NewEvent,
} from "./events.types";

type EventDocument = {
  eventId: string;
  schemaVersion: number;
  eventName: EventName;
  source: EventSource;
  actorId: string;
  entityType?: "TASK" | "COMMENT";
  entityId?: string;
  metadata: Record<string, unknown>;
  occurredAt: Date;
  receivedAt: Date;
};

export type EventQuery = {
  search?: string;
  eventName?: EventName;
  source?: EventSource;
  actorId?: string;
  entityType?: "TASK" | "COMMENT";
  entityId?: string;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
  sort?: "occurredAt" | "eventName" | "source" | "actorId" | "entityId";
  direction?: "asc" | "desc";
};

@Injectable()
export class EventsStore implements OnModuleDestroy {
  private connection?: Connection;
  private modelPromise?: Promise<Model<EventDocument>>;

  private model() {
    if (!this.modelPromise) {
      const uri =
        process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/workboard";
      const connection = mongoose.createConnection(uri, {
        serverSelectionTimeoutMS: 2000,
        maxPoolSize: 5,
        bufferCommands: false,
      });
      this.connection = connection;
      const schema = new Schema<EventDocument>(
        {
          eventId: { type: String, required: true },
          schemaVersion: { type: Number, required: true },
          eventName: {
            type: String,
            required: true,
            enum: [...frontendEventNames, ...backendEventNames],
          },
          source: {
            type: String,
            required: true,
            enum: ["FRONTEND", "BACKEND"],
          },
          actorId: { type: String, required: true },
          entityType: { type: String, enum: ["TASK", "COMMENT"] },
          entityId: { type: String },
          metadata: { type: Schema.Types.Mixed, required: true },
          occurredAt: { type: Date, required: true },
          receivedAt: { type: Date, required: true },
        },
        { collection: "events", strict: "throw", versionKey: false },
      );
      schema.index({ eventId: 1 }, { unique: true });
      schema.index({ occurredAt: -1 });
      schema.index({ eventName: 1, occurredAt: -1 });
      schema.index({ actorId: 1, occurredAt: -1 });
      schema.index({ entityType: 1, entityId: 1, occurredAt: -1 });
      const model = connection.model<EventDocument>("WorkboardEvent", schema);
      this.modelPromise = connection
        .asPromise()
        .then(async () => {
          await model.createIndexes();
          return model;
        })
        .catch(async (error: unknown) => {
          this.modelPromise = undefined;
          await connection.close().catch(() => undefined);
          throw error;
        });
    }
    return this.modelPromise;
  }

  async insertOnce(event: NewEvent) {
    const model = await this.model();
    await model.updateOne(
      { eventId: event.eventId },
      { $setOnInsert: event },
      { upsert: true, runValidators: true },
    );
  }

  async list(query: EventQuery) {
    const model = await this.model();
    const filter: Record<string, unknown> = {};
    if (query.search) {
      const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { eventName: { $regex: escaped, $options: "i" } },
        { actorId: { $regex: escaped, $options: "i" } },
        { entityId: { $regex: escaped, $options: "i" } },
      ];
    }
    if (query.eventName) filter.eventName = query.eventName;
    if (query.source) filter.source = query.source;
    if (query.actorId) filter.actorId = query.actorId;
    if (query.entityType) filter.entityType = query.entityType;
    if (query.entityId) filter.entityId = query.entityId;
    if (query.from || query.to) {
      filter.occurredAt = {
        ...(query.from ? { $gte: query.from } : {}),
        ...(query.to ? { $lte: query.to } : {}),
      };
    }
    const sortDirection = query.direction === "asc" ? 1 : -1;
    const sortField = query.sort ?? "occurredAt";
    const [data, totalItems] = await Promise.all([
      model
        .find(filter)
        .sort({ [sortField]: sortDirection, _id: sortDirection })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean()
        .exec(),
      model.countDocuments(filter).exec(),
    ]);
    return {
      data,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / query.pageSize),
      },
    };
  }

  async close() {
    await this.connection?.close();
    this.connection = undefined;
    this.modelPromise = undefined;
  }

  async onModuleDestroy() {
    await this.close();
  }
}
