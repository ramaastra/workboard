import {
  ForbiddenException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { TaskStatus } from "@prisma/client";

export type TaskActor = { id: string; role: "ADMIN" | "EMPLOYEE" };
export const canViewTask = (
  actor: TaskActor,
  task: { creatorId: string; assigneeId: string },
) =>
  actor.role === "ADMIN" ||
  actor.id === task.creatorId ||
  actor.id === task.assigneeId;
export const assertCanViewTask = (
  actor: TaskActor,
  task: { creatorId: string; assigneeId: string },
) => {
  if (!canViewTask(actor, task)) throw new ForbiddenException();
};
export const assertCanEditTask = (
  actor: TaskActor,
  task: { creatorId: string; assigneeId: string },
) => {
  if (actor.role !== "ADMIN" && actor.id !== task.creatorId)
    throw new ForbiddenException();
};
export const assertCategories = (ids: string[]) => {
  if (ids.length < 1 || ids.length > 5 || new Set(ids).size !== ids.length) {
    throw new UnprocessableEntityException(
      "Select between one and five unique categories",
    );
  }
};

export function transition(
  status: TaskStatus,
  action: string,
  actor: TaskActor,
  task: { creatorId: string; assigneeId: string },
  reason?: string,
) {
  const reviewer = actor.role === "ADMIN" || actor.id === task.creatorId;
  const assignee =
    actor.role === "ADMIN"
      ? actor.id === task.assigneeId
      : actor.id === task.assigneeId;
  const requiresReason = ["reject", "reopen", "cancel"].includes(action);
  if (
    requiresReason &&
    (!reason || reason.trim().length < 5 || reason.length > 1000)
  ) {
    throw new UnprocessableEntityException(
      "A reason between 5 and 1000 characters is required",
    );
  }
  const targets: Record<string, [TaskStatus, TaskStatus]> = {
    start: [TaskStatus.TODO, TaskStatus.IN_PROGRESS],
    submit: [TaskStatus.IN_PROGRESS, TaskStatus.IN_REVIEW],
    approve: [TaskStatus.IN_REVIEW, TaskStatus.DONE],
    reject: [TaskStatus.IN_REVIEW, TaskStatus.IN_PROGRESS],
    reopen: [TaskStatus.DONE, TaskStatus.IN_PROGRESS],
    cancel: [status, TaskStatus.CANCELLED],
  };
  const rule = targets[action];
  if (
    !rule ||
    status !== rule[0] ||
    (action === "cancel" &&
      !(
        [
          TaskStatus.TODO,
          TaskStatus.IN_PROGRESS,
          TaskStatus.IN_REVIEW,
        ] as TaskStatus[]
      ).includes(status))
  ) {
    throw new UnprocessableEntityException("Invalid task transition");
  }
  if (
    (["start", "submit"].includes(action) && !assignee) ||
    (["approve", "reject", "reopen", "cancel"].includes(action) && !reviewer)
  ) {
    throw new ForbiddenException();
  }
  return rule[1];
}
