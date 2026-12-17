import { Inject, Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  backendEventNames,
  EventMetadata,
  EventName,
  EventSource,
  isBackendEventName,
  isUuid,
  metadataByteLength,
  NewEvent,
  validateMetadata,
} from "./events.types";
import { EventQuery, EventsStore } from "./events.store";

export type EventWriter = Pick<EventsStore, "insertOnce" | "list">;

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(@Inject(EventsStore) private readonly store: EventWriter) {}

  async capture(input: {
    eventId?: string;
    eventName: EventName;
    source: EventSource;
    actorId: string;
    entityType?: "TASK" | "COMMENT";
    entityId?: string;
    metadata: EventMetadata;
    occurredAt?: Date;
  }) {
    try {
      const event: NewEvent = {
        eventId: input.eventId ?? randomUUID(),
        schemaVersion: 1,
        eventName: input.eventName,
        source: input.source,
        actorId: input.actorId,
        ...(input.entityType ? { entityType: input.entityType } : {}),
        ...(input.entityId ? { entityId: input.entityId } : {}),
        metadata: input.metadata,
        occurredAt: input.occurredAt ?? new Date(),
        receivedAt: new Date(),
      };
      if (
        !isUuid(event.eventId) ||
        !isUuid(event.actorId) ||
        (event.entityId !== undefined && !isUuid(event.entityId)) ||
        !validateMetadata(event.eventName, event.metadata) ||
        metadataByteLength(event.metadata) > 4096
      ) {
        this.logger.warn(`Rejected invalid ${event.eventName} analytics event`);
        return false;
      }
      await this.store.insertOnce(event);
      return true;
    } catch (error) {
      const errorType = error instanceof Error ? error.name : "UnknownError";
      this.logger.warn(
        `Unable to persist ${input.eventName} analytics event (${errorType})`,
      );
      return false;
    }
  }

  async captureBackend(
    eventName: (typeof backendEventNames)[number],
    actorId: string,
    entityType: "TASK" | "COMMENT",
    entityId: string,
    metadata: EventMetadata,
  ) {
    if (!isBackendEventName(eventName)) return false;
    return this.capture({
      eventName,
      source: "BACKEND",
      actorId,
      entityType,
      entityId,
      metadata,
    });
  }

  list(query: EventQuery) {
    return this.store.list(query);
  }
}
