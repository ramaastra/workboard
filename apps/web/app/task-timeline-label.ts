const taskActionLabels: Record<string, string> = {
  created: "created this task",
  updated: "updated this task",
  deleted: "deleted this task",
  start: "started this task",
  submit: "submitted this task for review",
  approve: "approved this task",
  reject: "rejected this task",
  reopen: "reopened this task",
  cancel: "cancelled this task",
  reassign: "reassigned this task",
};

export function taskAuditLabel(action: string | undefined) {
  if (!action) return "recorded an activity on this task";
  return (
    taskActionLabels[action.toLowerCase()] ??
    "recorded an activity on this task"
  );
}
