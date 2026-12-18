import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma.service";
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
type StoredEventList = Awaited<ReturnType<EventWriter["list"]>>;
type ListedEvent = StoredEventList["data"][number] & {
  actorName?: string;
  actorHref?: string;
  entityName?: string;
  entityHref?: string;
};
type EventList = Omit<StoredEventList, "data"> & { data: ListedEvent[] };

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @Inject(EventsStore) private readonly store: EventWriter,
    @Optional() @Inject(PrismaService) private readonly db?: PrismaService,
  ) {}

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

  async list(query: EventQuery): Promise<EventList> {
    const result = await this.store.list(query);
    if (!this.db || result.data.length === 0)
      return {
        ...result,
        data: result.data.map((event) => ({
          ...event,
          actorName: undefined,
          entityName: undefined,
        })),
      };

    const actorIds = [...new Set(result.data.map((event) => event.actorId))];
    const taskIds = [
      ...new Set(
        result.data
          .filter((event) => event.entityType === "TASK" && event.entityId)
          .map((event) => event.entityId!),
      ),
    ];
    const commentIds = [
      ...new Set(
        result.data
          .filter((event) => event.entityType === "COMMENT" && event.entityId)
          .map((event) => event.entityId!),
      ),
    ];

    const [actors, tasks, comments] = await Promise.all([
      this.db.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, status: true },
      }),
      this.db.task.findMany({
        where: { id: { in: taskIds }, deletedAt: null },
        select: { id: true, title: true },
      }),
      this.db.comment.findMany({
        where: { id: { in: commentIds }, task: { deletedAt: null } },
        select: { id: true, task: { select: { id: true, title: true } } },
      }),
    ]);
    const actorsById = new Map(actors.map((actor) => [actor.id, actor]));
    const tasksById = new Map(tasks.map((task) => [task.id, task]));
    const commentsById = new Map(
      comments.map((comment) => [comment.id, comment]),
    );

    return {
      ...result,
      data: result.data.map((event) => {
        const actor = actorsById.get(event.actorId);
        const task =
          event.entityType === "TASK" && event.entityId
            ? tasksById.get(event.entityId)
            : event.entityType === "COMMENT" && event.entityId
              ? commentsById.get(event.entityId)?.task
              : undefined;
        return {
          ...event,
          actorName: actor?.name,
          ...(actor?.status === "ACTIVE"
            ? { actorHref: `/employees/${actor.id}` }
            : {}),
          entityName: task?.title,
          ...(task ? { entityHref: `/tasks/${task.id}` } : {}),
        };
      }),
    };
  }
}
