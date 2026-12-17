type FrontendEventName = "task.viewed" | "task.searched" | "task.filtered";

type TrackEventInput = {
  eventName: FrontendEventName;
  entityType?: "TASK";
  entityId?: string;
  metadata: Record<string, unknown>;
};

export function createTaskViewDeduper() {
  let lastTaskId: string | null = null;
  return {
    shouldSend(taskId: string) {
      if (lastTaskId === taskId) return false;
      lastTaskId = taskId;
      return true;
    },
    reset() {
      lastTaskId = null;
    },
  };
}

export function trackEvent(event: TrackEventInput) {
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        eventId: crypto.randomUUID(),
        schemaVersion: 1,
        eventName: event.eventName,
        ...(event.entityType ? { entityType: event.entityType } : {}),
        ...(event.entityId ? { entityId: event.entityId } : {}),
        metadata: event.metadata,
        occurredAt: new Date().toISOString(),
      }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics must never interrupt normal task navigation or editing.
  }
}
