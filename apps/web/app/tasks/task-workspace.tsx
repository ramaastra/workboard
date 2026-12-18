"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BackLink } from "@/components/ui/back-link";
import { toast } from "sonner";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@/components/ui/controls";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { type Task } from "../mock-data";
import { TaskControls, useListState } from "../task-controls";
import { TaskTable } from "../task-table";
import { taskAuditLabel } from "../task-timeline-label";
import { createTaskViewDeduper, trackEvent } from "@/lib/events";
import { employeeAssigneeOptions } from "@/lib/searchable-select-options";
import { useDebouncedValue } from "../use-debounced-value";
import { buildTaskListQuery } from "../task-list-query";
import {
  clearWorkspaceUserCache,
  WorkspaceShell,
} from "@/components/workspace-shell";
import {
  getTaskListReturnUrl,
  serializeListState,
  taskListReturnStorageKey,
} from "../list-state-url";

type ApiUser = { id: string; name: string; email: string };
type ApiCategory = { id: string; name: string };
type ApiTask = {
  id: string;
  title: string;
  description: string;
  status: "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE" | "CANCELLED";
  priority: "LOW" | "MEDIUM" | "HIGH";
  assigneeId: string;
  creatorId: string;
  version: number;
  dueDate: string | null;
  createdAt: string;
  creator: { name: string };
  assignee: { id: string; name: string; email?: string };
  categories: { category: { id: string; name: string } }[];
};
type ApiComment = {
  id: string;
  content: string;
  author: { name: string };
  createdAt: string;
  editedAt: string | null;
};
type ApiTimelineEntry = {
  kind: "comment" | "audit";
  at: string;
  item: ApiComment & {
    actor?: { name: string };
    action?: string;
    entityType?: string;
    reason?: string | null;
  };
};
const workflowConfirmations = {
  submit: {
    title: "Submit for review?",
    confirm: "Submit for review",
    nextStatus: "In review",
    reasonRequired: false,
  },
  approve: {
    title: "Approve task?",
    confirm: "Approve task",
    nextStatus: "Done",
    reasonRequired: false,
  },
  reject: {
    title: "Reject task?",
    confirm: "Reject task",
    nextStatus: "In progress",
    reasonRequired: true,
  },
  reopen: {
    title: "Reopen task?",
    confirm: "Reopen task",
    nextStatus: "In progress",
    reasonRequired: true,
  },
  cancel: {
    title: "Cancel task?",
    confirm: "Cancel task",
    nextStatus: "Cancelled",
    reasonRequired: true,
  },
} as const;
type WorkflowConfirmation = keyof typeof workflowConfirmations;

async function apiErrorMessage(response: Response, fallback: string) {
  const problem = await response.json().catch(() => null);
  if (typeof problem?.message === "string") return problem.message;
  if (Array.isArray(problem?.message)) return problem.message.join(" ");
  if (typeof problem?.detail === "string") return problem.detail;
  return fallback;
}

const blank: Task = {
  id: 0,
  title: "",
  description: "",
  status: "To do",
  priority: "Medium",
  assignee: "",
  creator: "",
  categories: [],
  due: "",
  created: "",
};

function StatusBadge({ value }: { value: string }) {
  const variants: Record<
    string,
    "todo" | "progress" | "review" | "done" | "cancelled"
  > = {
    "To do": "todo",
    "In progress": "progress",
    "In review": "review",
    Done: "done",
    Cancelled: "cancelled",
  };
  return <Badge variant={variants[value] || "outline"}>{value}</Badge>;
}

function taskDraftHasChanges(draft: Task, original: Task | null) {
  if (!original || draft.id !== original.id) return true;
  const draftCategories = [...draft.categories].sort();
  const originalCategories = [...original.categories].sort();
  return (
    draft.title.trim() !== original.title ||
    draft.description !== original.description ||
    draft.assigneeId !== original.assigneeId ||
    draft.priority !== original.priority ||
    draft.due !== original.due ||
    draftCategories.length !== originalCategories.length ||
    draftCategories.some(
      (category, index) => category !== originalCategories[index],
    )
  );
}

function ActivityTimeline({ entries }: { entries: ApiTimelineEntry[] }) {
  if (entries.length === 0)
    return <p className="text-sm text-muted-foreground">No activity yet.</p>;

  return (
    <div className="grid gap-5">
      {entries.map((entry, index) => {
        const item = entry.item;
        const isComment = entry.kind === "comment";
        const actor = isComment ? item.author?.name : item.actor?.name;
        return (
          <div
            className="flex gap-3 text-sm"
            key={`${entry.kind}-${item.id}-${index}`}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-status-done-bg text-status-done">
              {isComment ? (
                "“"
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p>
                <strong>{actor ?? "Workboard"}</strong>
                {isComment ? " commented" : ` ${taskAuditLabel(item.action)}`}
              </p>
              {isComment && (
                <p className="mt-1 whitespace-pre-wrap text-foreground">
                  {item.content}
                </p>
              )}
              {!isComment && item.reason && (
                <p className="mt-1 whitespace-pre-wrap text-foreground">
                  {item.reason}
                </p>
              )}
              <time
                className="text-xs text-muted-foreground"
                dateTime={entry.at}
              >
                {new Date(entry.at).toLocaleString()}
              </time>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function TaskWorkspace() {
  const pathname = usePathname();
  const router = useRouter();
  const isCreateRoute = pathname === "/tasks/new";
  const isEditRoute = pathname.endsWith("/edit");
  const routeTaskId = pathname.match(/^\/tasks\/([^/]+)/)?.[1];
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskListMeta, setTaskListMeta] = useState({
    page: 1,
    pageSize: 20,
    totalItems: 0,
    totalPages: 0,
  });
  const [taskListLoading, setTaskListLoading] = useState(true);
  const [taskListError, setTaskListError] = useState("");
  const [listDataReady, setListDataReady] = useState(false);
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    role: "ADMIN" | "EMPLOYEE";
  } | null>(null);
  const [error, setError] = useState("");
  const [list, setList, listReady] = useListState();
  const debouncedSearch = useDebouncedValue(list.search);
  const page = list.page;
  const setPage = (nextPage: number) =>
    setList((current) => ({ ...current, page: nextPage }));
  const [selected, setSelected] = useState<Task | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const [errors, setErrors] = useState(false);
  const [comment, setComment] = useState("");
  const [timeline, setTimeline] = useState<ApiTimelineEntry[]>([]);
  const [activityOpen, setActivityOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [reason, setReason] = useState("");
  const [action, setAction] = useState<WorkflowConfirmation | "">("");
  const [workflowPending, setWorkflowPending] = useState(false);
  const [workflowError, setWorkflowError] = useState("");
  const workflowPendingRef = useRef(false);
  const [savingTask, setSavingTask] = useState(false);
  const savingTaskRef = useRef(false);
  const [postingComment, setPostingComment] = useState(false);
  const postingCommentRef = useRef(false);
  const [deletingTask, setDeletingTask] = useState(false);
  const deletingTaskRef = useRef(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const loggingOutRef = useRef(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const workflowTriggerRef = useRef<HTMLButtonElement | null>(null);
  const workflowHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const viewedTaskRef = useRef(createTaskViewDeduper());
  const taskEntryPointRef = useRef<"TASK_LIST" | "DIRECT_LINK">("DIRECT_LINK");
  const lastSearchRef = useRef<string | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFilterRef = useRef<string | null>(null);
  const searchContextRef = useRef({
    filters: list.filters,
    view: list.view,
    search: list.search,
    tasks,
    totalItems: taskListMeta.totalItems,
  });
  searchContextRef.current = {
    filters: list.filters,
    view: list.view,
    search: list.search,
    tasks,
    totalItems: taskListMeta.totalItems,
  };

  useEffect(() => {
    if (!routeTaskId || routeTaskId === "new" || isEditRoute) {
      viewedTaskRef.current.reset();
      taskEntryPointRef.current = "DIRECT_LINK";
      return;
    }
    if (routeLoading || !selected || String(selected.id) !== routeTaskId)
      return;
    if (!viewedTaskRef.current.shouldSend(routeTaskId)) return;
    trackEvent({
      eventName: "task.viewed",
      entityType: "TASK",
      entityId: routeTaskId,
      metadata: { entryPoint: taskEntryPointRef.current },
    });
  }, [routeTaskId, routeLoading, selected, isEditRoute]);

  useEffect(() => {
    if (!listReady) return;
    const search = list.search.trim();
    if (lastSearchRef.current === null) {
      lastSearchRef.current = search;
      return;
    }
    if (lastSearchRef.current === search) return;
    lastSearchRef.current = search;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (search.length < 2) return;
    searchTimerRef.current = setTimeout(() => {
      const {
        filters,
        view: selectedView,
        totalItems,
      } = searchContextRef.current;
      const activeFilters = filters.map(({ field }) =>
        field === "dueFrom" || field === "dueTo"
          ? "due"
          : field === "createdFrom" || field === "createdTo"
            ? "created"
            : field,
      );
      const view = selectedView.toUpperCase().replaceAll(" ", "_");
      trackEvent({
        eventName: "task.searched",
        metadata: {
          searchLength: Math.min(search.length, 200),
          matchedCount: totalItems,
          activeFilters: [...new Set(activeFilters)],
          selectedView: view,
        },
      });
    }, 600);
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [list.search, listReady]);

  useEffect(() => {
    if (!listReady) return;
    const signature = JSON.stringify(list.filters);
    if (lastFilterRef.current === null) {
      lastFilterRef.current = signature;
      return;
    }
    if (lastFilterRef.current === signature) return;
    lastFilterRef.current = signature;
    const activeFilters = list.filters.map(({ field }) =>
      field === "dueFrom" || field === "dueTo"
        ? "due"
        : field === "createdFrom" || field === "createdTo"
          ? "created"
          : field,
    );
    trackEvent({
      eventName: "task.filtered",
      metadata: {
        activeFilters: [...new Set(activeFilters)],
        filterCount: new Set(activeFilters).size,
        matchedCount: taskListMeta.totalItems,
      },
    });
  }, [
    list.filters,
    list.search,
    list.view,
    taskListMeta.totalItems,
    listReady,
  ]);

  function currentTaskListUrl() {
    if (pathname !== "/tasks") return getTaskListReturnUrl();
    const query = serializeListState(list, location.search);
    const url = `/tasks${query ? `?${query}` : ""}`;
    try {
      sessionStorage.setItem(taskListReturnStorageKey, url);
    } catch {
      /* Session storage is optional. */
    }
    return url;
  }

  const displayTask = (t: ApiTask): Task => ({
    id: t.id,
    creatorId: t.creatorId,
    title: t.title,
    description: t.description,
    status: (
      {
        TODO: "To do",
        IN_PROGRESS: "In progress",
        IN_REVIEW: "In review",
        DONE: "Done",
        CANCELLED: "Cancelled",
      } as const
    )[t.status],
    priority: t.priority[0] + t.priority.slice(1).toLowerCase(),
    assignee: t.assignee.name,
    assigneeId: t.assigneeId,
    assigneeEmail: t.assignee.email,
    creator: t.creator.name,
    categories: t.categories.map((c) => c.category.name),
    categoryIds: t.categories.map((c) => c.category.id),
    due: t.dueDate?.slice(0, 10) ?? "",
    created: t.createdAt.slice(0, 10),
    version: t.version,
  });
  const assigneeOptions = useMemo(
    () =>
      employeeAssigneeOptions(
        users,
        draft?.assigneeId
          ? {
              id: draft.assigneeId,
              name: draft.assignee,
              email: draft.assigneeEmail,
            }
          : undefined,
      ),
    [users, draft?.assigneeId, draft?.assignee, draft?.assigneeEmail],
  );
  const hasDraftChanges = draft ? taskDraftHasChanges(draft, selected) : false;
  async function refreshTasks() {
    const query = buildTaskListQuery(list, categories, debouncedSearch);
    const r = await fetch(`/api/tasks?${query.toString()}`);
    if (r.status === 401) {
      location.assign("/login");
      return;
    }
    if (!r.ok) throw new Error("Unable to refresh tasks");
    const data: {
      data: ApiTask[];
      meta: {
        page: number;
        pageSize: number;
        totalItems: number;
        totalPages: number;
      };
    } = await r.json();
    setTasks(data.data.map(displayTask));
    setTaskListMeta(data.meta);
    setTaskListError("");
  }
  function editTask(task: Task) {
    currentTaskListUrl();
    router.push(`/tasks/${task.id}/edit`);
  }
  async function deleteTaskFromList(task: Task) {
    if (task.version === undefined)
      throw new Error("Task version is unavailable. Reload the task list.");
    const response = await fetch(`/api/tasks/${task.id}`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ version: task.version }),
    });
    if (response.status === 401) {
      toast.error("Your session expired. Please sign in again.");
      router.replace("/login");
      throw new Error("Your session expired. Please sign in again.");
    }
    if (response.status === 409) {
      await refreshTasks().catch(() => undefined);
      throw new Error("Task changed elsewhere. Reload it before deleting.");
    }
    if (!response.ok)
      throw new Error(await apiErrorMessage(response, "Unable to delete task"));
    toast.success("Task deleted.", { duration: 3500 });
    await refreshTasks().catch(() => {
      setTaskListError(
        "Task deleted, but the task list could not be refreshed.",
      );
    });
  }
  const refreshTasksRef = useRef(refreshTasks);
  refreshTasksRef.current = refreshTasks;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const mr = await fetch("/api/auth/me");
      if (mr.status === 401) {
        location.assign("/login");
        return;
      }
      if (!mr.ok) throw new Error("Unable to load account");
      const me = await mr.json();
      const [ur, cr] = await Promise.all([
        fetch("/api/users"),
        fetch("/api/categories"),
      ]);
      if (!ur.ok || !cr.ok)
        throw new Error("Unable to load assignees and categories");
      if (cancelled) return;
      setCurrentUser(me);
      setUsers(await ur.json());
      setCategories(await cr.json());
      setListDataReady(true);
    })().catch((e) => {
      if (!cancelled)
        setError(
          e instanceof Error ? e.message : "Unable to load Workboard data",
        );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!listReady || !listDataReady || pathname !== "/tasks") return;
    if (debouncedSearch.trim() !== list.search.trim()) {
      setTaskListLoading(true);
      return;
    }
    let active = true;
    setTaskListLoading(true);
    refreshTasksRef
      .current()
      .catch((cause: unknown) => {
        if (active)
          setTaskListError(
            cause instanceof Error ? cause.message : "Unable to load tasks.",
          );
      })
      .finally(() => {
        if (active) setTaskListLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    debouncedSearch,
    list.direction,
    list.filters,
    list.page,
    list.search,
    list.size,
    list.sort,
    list.view,
    listDataReady,
    listReady,
    pathname,
  ]);

  useEffect(() => {
    if (isCreateRoute) {
      setRouteLoading(false);
      setSelected(null);
      setDraft({ ...blank, categories: [] });
      return;
    }
    if (!routeTaskId || routeTaskId === "new") {
      setRouteLoading(false);
      setSelected(null);
      setDraft(null);
      return;
    }
    let cancelled = false;
    setRouteLoading(true);
    (async () => {
      const response = await fetch(`/api/tasks/${routeTaskId}`);
      if (response.status === 401) {
        location.assign("/login");
        return;
      }
      if (response.status === 403)
        throw new Error("You don’t have permission to view this task.");
      if (response.status === 404) throw new Error("Task not found.");
      if (!response.ok) throw new Error("Unable to load task.");
      const task = displayTask(await response.json());
      const timelineResponse = await fetch(
        `/api/tasks/${routeTaskId}/timeline`,
      );
      if (!timelineResponse.ok)
        throw new Error("Unable to load task timeline.");
      const taskTimeline: ApiTimelineEntry[] = await timelineResponse.json();
      if (cancelled) return;
      setSelected(task);
      setTimeline(taskTimeline);
      if (isEditRoute) setDraft({ ...task, categories: [...task.categories] });
      else setDraft(null);
    })()
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Unable to load task");
      })
      .finally(() => {
        if (!cancelled) setRouteLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, isCreateRoute, isEditRoute, routeTaskId]);

  async function openTask(task: Task) {
    setError("");
    currentTaskListUrl();
    taskEntryPointRef.current = "TASK_LIST";
    router.push(`/tasks/${task.id}`);
  }

  function openNewTask() {
    currentTaskListUrl();
    router.push("/tasks/new");
    setErrors(false);
  }

  async function save() {
    if (!draft || (draft.id && !hasDraftChanges) || savingTaskRef.current)
      return;
    const updating = Boolean(draft.id);
    const assignee = users.find((u) => u.id === draft.assigneeId);
    const keepExistingAssignee = Boolean(
      updating && selected?.assigneeId === draft.assigneeId,
    );
    const categoryIds = draft.categories
      .map((n) => categories.find((c) => c.name === n)?.id)
      .filter((id): id is string => Boolean(id));
    if (
      draft.title.trim().length < 3 ||
      !draft.description.trim() ||
      (!assignee && !keepExistingAssignee) ||
      categoryIds.length < 1 ||
      categoryIds.length > 5
    ) {
      setErrors(true);
      return;
    }
    const body = {
      title: draft.title.trim(),
      description: draft.description,
      priority: draft.priority.toUpperCase(),
      ...(!keepExistingAssignee && assignee ? { assigneeId: assignee.id } : {}),
      categoryIds,
      dueDate: draft.due || null,
      ...(draft.id ? { version: draft.version } : {}),
    };
    savingTaskRef.current = true;
    setSavingTask(true);
    try {
      const r = await fetch(
        draft.id ? `/api/tasks/${draft.id}` : "/api/tasks",
        {
          method: draft.id ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (r.status === 401) {
        toast.error("Your session expired. Please sign in again.", {
          id: "task-save-session-expired",
          duration: 6500,
        });
        router.replace("/login");
        return;
      }
      if (r.status === 409) {
        const message =
          "This task changed elsewhere. Reload it before saving again.";
        setError(message);
        toast.error(message, {
          id: `task-${draft.id}-save-conflict`,
          duration: 6500,
        });
        await refreshTasks().catch(() => undefined);
        return;
      }
      if (!r.ok)
        throw new Error(await apiErrorMessage(r, "Unable to save task"));
      const saved: ApiTask = await r.json();
      toast.success(updating ? "Task updated." : "Task created.", {
        id: `task-${saved.id}-${updating ? "updated" : "created"}`,
        duration: 3500,
      });
      await refreshTasks().catch(() =>
        setError("Task saved, but the task list could not be refreshed."),
      );
      if (selected && selected.id === draft.id) setSelected(displayTask(saved));
      setErrors(false);
      setError("");
      router.push(getTaskListReturnUrl());
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to save task";
      setError(message);
      toast.error(message, {
        id: `task-${draft.id || "new"}-save-error`,
        duration: 6500,
      });
    } finally {
      savingTaskRef.current = false;
      setSavingTask(false);
    }
  }

  function closeDraft() {
    if (!draft) return;
    const original = draft.id
      ? tasks.find((task) => task.id === draft.id)
      : blank;
    const changed = JSON.stringify(draft) !== JSON.stringify(original);
    if (changed && !window.confirm("Discard your unsaved changes?")) return;
    setErrors(false);
    router.push(
      isEditRoute && selected
        ? `/tasks/${selected.id}`
        : getTaskListReturnUrl(),
    );
  }

  function closeAction() {
    setAction("");
    setReason("");
    setWorkflowError("");
    const trigger = workflowTriggerRef.current;
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus();
      else workflowHeadingRef.current?.focus();
    });
  }

  function requestTransition(
    event: React.MouseEvent<HTMLButtonElement>,
    nextAction: WorkflowConfirmation,
  ) {
    workflowTriggerRef.current = event.currentTarget;
    setWorkflowError("");
    setReason("");
    setAction(nextAction);
  }

  async function transition(
    actionKey: WorkflowConfirmation | "start",
    reasonText?: string,
  ) {
    if (!selected) return;
    if (workflowPendingRef.current) return;
    workflowPendingRef.current = true;
    setWorkflowPending(true);
    setWorkflowError("");
    setError("");
    try {
      const r = await fetch(`/api/tasks/${selected.id}/${actionKey}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          version: selected.version,
          ...(reasonText ? { reason: reasonText } : {}),
        }),
      });
      if (r.status === 409) {
        const message =
          "This task changed elsewhere. The latest status has been reloaded; review it before trying again.";
        toast.error(message, {
          id: `task-${selected.id}-workflow-conflict`,
          duration: 6500,
        });
        if (actionKey === "start") setError(message);
        else setWorkflowError(message);
        await refreshTasks().catch(() => undefined);
        try {
          const fresh = await fetch(`/api/tasks/${selected.id}`);
          if (fresh.ok) setSelected(displayTask(await fresh.json()));
        } catch {
          /* Keep the conflict dialog open if reloading the task also fails. */
        }
        return;
      }
      if (r.status === 401) {
        toast.error("Your session expired. Please sign in again.", {
          id: `task-${selected.id}-workflow-session-expired`,
          duration: 6500,
        });
        router.replace("/login");
        return;
      }
      if (!r.ok)
        throw new Error(await apiErrorMessage(r, "Unable to update task"));
      const updated: ApiTask = await r.json();
      const successMessages: Record<WorkflowConfirmation | "start", string> = {
        start: "Task started.",
        submit: "Task submitted for review.",
        approve: "Task approved.",
        reject: "Changes requested.",
        reopen: "Task reopened.",
        cancel: "Task cancelled.",
      };
      toast.success(successMessages[actionKey], {
        id: `task-${selected.id}-${actionKey}`,
        duration: 3500,
      });
      setSelected(displayTask(updated));
      if (actionKey !== "start") closeAction();
      await refreshTasks().catch(() =>
        setError("Task updated, but the task list could not be refreshed."),
      );
      try {
        const timelineResponse = await fetch(
          `/api/tasks/${selected.id}/timeline`,
        );
        if (timelineResponse.ok) setTimeline(await timelineResponse.json());
      } catch {
        /* The workflow action succeeded; timeline refresh is a background read. */
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to update task";
      toast.error(message, {
        id: `task-${selected.id}-${actionKey}-error`,
        duration: 6500,
      });
      if (actionKey === "start") setError(message);
      else setWorkflowError(message);
    } finally {
      workflowPendingRef.current = false;
      setWorkflowPending(false);
    }
  }
  async function addComment(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !comment.trim() || postingCommentRef.current) return;
    postingCommentRef.current = true;
    setPostingComment(true);
    try {
      const r = await fetch(`/api/tasks/${selected.id}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: comment }),
      });
      if (r.status === 401) {
        toast.error("Your session expired. Please sign in again.", {
          id: `task-${selected.id}-comment-session-expired`,
          duration: 6500,
        });
        router.replace("/login");
        return;
      }
      if (!r.ok)
        throw new Error(await apiErrorMessage(r, "Unable to post comment"));
      const created: { id: string } = await r.json();
      toast.success("Comment posted.", {
        id: `comment-${created.id}-created`,
        duration: 3500,
      });
      setComment("");
      try {
        const tr = await fetch(`/api/tasks/${selected.id}/timeline`);
        if (tr.ok) setTimeline(await tr.json());
      } catch {
        /* The comment was posted; timeline refresh is a background read. */
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to post comment";
      setError(message);
      toast.error(message, {
        id: `task-${selected.id}-comment-error`,
        duration: 6500,
      });
    } finally {
      postingCommentRef.current = false;
      setPostingComment(false);
    }
  }
  async function removeTask() {
    if (!selected || deletingTaskRef.current) return;
    deletingTaskRef.current = true;
    setDeletingTask(true);
    try {
      const r = await fetch(`/api/tasks/${selected.id}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: selected.version }),
      });
      if (r.status === 401) {
        toast.error("Your session expired. Please sign in again.", {
          id: `task-${selected.id}-delete-session-expired`,
          duration: 6500,
        });
        router.replace("/login");
        return;
      }
      if (r.status === 409) {
        const message = "Task changed elsewhere. Reload it before deleting.";
        setError(message);
        toast.error(message, {
          id: `task-${selected.id}-delete-conflict`,
          duration: 6500,
        });
        await refreshTasks().catch(() => undefined);
        return;
      }
      if (!r.ok)
        throw new Error(await apiErrorMessage(r, "Unable to delete task"));
      toast.success("Task deleted.", {
        id: `task-${selected.id}-deleted`,
        duration: 3500,
      });
      await refreshTasks().catch(() =>
        setError("Task deleted, but the task list could not be refreshed."),
      );
      router.push(getTaskListReturnUrl());
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to delete task";
      setError(message);
      toast.error(message, {
        id: `task-${selected.id}-delete-error`,
        duration: 6500,
      });
    } finally {
      deletingTaskRef.current = false;
      setDeletingTask(false);
    }
  }
  async function logout() {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok)
        throw new Error(await apiErrorMessage(response, "Unable to sign out"));
      clearWorkspaceUserCache();
      toast.success("Signed out.", {
        id: `user-${currentUser?.id ?? "session"}-signed-out`,
        duration: 3500,
      });
      router.replace("/login");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to sign out";
      toast.error(message, {
        id: "logout-error",
        duration: 6500,
      });
    } finally {
      loggingOutRef.current = false;
      setLoggingOut(false);
    }
  }

  const confirmation = action ? workflowConfirmations[action] : null;

  return (
    <WorkspaceShell
      user={currentUser}
      section={selected ? "none" : "tasks"}
      breadcrumb="Tasks"
      onTasksNavigate={() => {
        const returnUrl = getTaskListReturnUrl();
        if (`${location.pathname}${location.search}` !== returnUrl)
          router.push(returnUrl);
      }}
      onLogout={logout}
      logoutBusy={loggingOut}
    >
      {routeLoading || ((isCreateRoute || isEditRoute) && !draft) ? (
        <div
          className="mx-auto max-w-[1500px] px-5 py-10 text-sm text-muted-foreground md:px-10"
          role="status"
        >
          Loading task…
        </div>
      ) : routeTaskId && routeTaskId !== "new" && !selected ? (
        <div
          className="mx-auto max-w-[1500px] px-5 py-10 text-sm text-destructive md:px-10"
          role="alert"
        >
          {error || "Task not found."}
        </div>
      ) : draft ? (
        <section className="mx-auto max-w-[1500px] px-5 py-7 md:px-10 md:py-10">
          <BackLink onClick={closeDraft}>
            {isEditRoute ? "Back to task details" : "Back to tasks"}
          </BackLink>
          <div className="mb-5 border-b border-border pb-4">
            <h1 className="text-page-title font-semibold">
              {draft.id ? "Edit task" : "Create task"}
            </h1>
          </div>
          {draft && (
            <form
              className="mx-auto grid w-full max-w-2xl gap-4 rounded-xl border border-border bg-card p-6"
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <FormField
                id="task-title"
                label="Task title"
                required
                error={
                  errors && draft.title.trim().length < 3
                    ? "Enter at least 3 characters."
                    : undefined
                }
              >
                <Input
                  id="task-title"
                  autoFocus
                  value={draft.title}
                  maxLength={150}
                  aria-required="true"
                  aria-invalid={errors && draft.title.trim().length < 3}
                  aria-describedby={
                    errors && draft.title.trim().length < 3
                      ? "task-title-hint"
                      : undefined
                  }
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.target.value })
                  }
                  placeholder="Task title"
                />
              </FormField>
              <FormField
                id="task-description"
                label="Description"
                required
                error={
                  errors && !draft.description.trim()
                    ? "Add a description."
                    : undefined
                }
              >
                <Textarea
                  id="task-description"
                  autoResize
                  value={draft.description}
                  maxLength={5000}
                  aria-required="true"
                  aria-invalid={errors && !draft.description.trim()}
                  aria-describedby={
                    errors && !draft.description.trim()
                      ? "task-description-hint"
                      : undefined
                  }
                  onChange={(event) =>
                    setDraft({ ...draft, description: event.target.value })
                  }
                  placeholder="Add task details"
                />
              </FormField>
              <FormField
                id="task-assignee"
                label="Assignee"
                required
                error={
                  errors && !draft.assigneeId
                    ? "Select an assignee."
                    : undefined
                }
              >
                <SearchableSelect
                  id="task-assignee"
                  label="Assignee"
                  options={assigneeOptions}
                  value={draft.assigneeId ?? ""}
                  required
                  invalid={errors && !draft.assigneeId}
                  describedBy={
                    errors && !draft.assigneeId
                      ? "task-assignee-hint"
                      : undefined
                  }
                  onChange={(value) => {
                    const assigneeId = value as string;
                    const assignee = users.find(
                      (user) => user.id === assigneeId,
                    );
                    const currentAssignee = assigneeOptions.find(
                      (option) => option.value === assigneeId,
                    );
                    setDraft({
                      ...draft,
                      assigneeId,
                      assignee: assignee?.name ?? currentAssignee?.label ?? "",
                      assigneeEmail: assignee?.email,
                    });
                  }}
                />
              </FormField>
              <FormField id="task-priority" label="Priority" required>
                <Select
                  value={draft.priority}
                  onValueChange={(value) =>
                    setDraft({ ...draft, priority: value })
                  }
                >
                  <SelectTrigger
                    id="task-priority"
                    aria-label="Priority"
                    aria-required="true"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["Low", "Medium", "High"].map((value) => (
                      <SelectItem key={value} value={value}>
                        {value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField
                id="task-categories"
                label="Categories"
                required
                error={
                  errors &&
                  (draft.categories.length < 1 || draft.categories.length > 5)
                    ? "Select 1–5 categories."
                    : undefined
                }
              >
                <SearchableSelect
                  id="task-categories"
                  label="Categories"
                  options={categories.map((c) => c.name)}
                  value={draft.categories}
                  required
                  multiple
                  max={5}
                  invalid={
                    errors &&
                    (draft.categories.length < 1 || draft.categories.length > 5)
                  }
                  describedBy={
                    errors &&
                    (draft.categories.length < 1 || draft.categories.length > 5)
                      ? "task-categories-hint"
                      : undefined
                  }
                  onChange={(value) =>
                    setDraft({ ...draft, categories: value as string[] })
                  }
                />
              </FormField>
              <FormField id="task-due" label="Due date">
                <DatePicker
                  id="task-due"
                  value={draft.due}
                  onChange={(due) => setDraft({ ...draft, due })}
                />
              </FormField>
              <div className="flex justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeDraft}
                  disabled={savingTask}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingTask || (!!draft.id && !hasDraftChanges)}
                >
                  {savingTask
                    ? "Saving…"
                    : draft.id
                      ? "Save changes"
                      : "Create task"}
                </Button>
              </div>
            </form>
          )}
        </section>
      ) : selected ? (
        <div className="mx-auto max-w-[1500px] px-5 py-7 md:px-10 md:py-10">
          <BackLink onClick={() => router.push(getTaskListReturnUrl())}>
            Back to tasks
          </BackLink>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-5">
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-page-title font-semibold tracking-[-0.035em]">
                {selected.title}
              </h1>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusBadge value={selected.status} />
                <Badge
                  variant={
                    selected.priority === "High"
                      ? "cancelled"
                      : selected.priority === "Medium"
                        ? "review"
                        : "todo"
                  }
                >
                  {selected.priority}
                </Badge>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-start gap-2 sm:shrink-0 sm:justify-end">
              <Button
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  router.push(`/tasks/${selected.id}/edit`);
                }}
              >
                <Pencil className="size-4" aria-hidden="true" />
                Edit task
              </Button>
              <Button
                variant="outline"
                className="shrink-0 border-destructive/30 text-destructive hover:border-destructive/50 hover:bg-destructive/5"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete task
              </Button>
            </div>
          </div>
          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(230px,0.9fr)]">
            <section className="min-w-0">
              <h2 className="text-section-title font-semibold">Description</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-foreground">
                {selected.description}
              </p>
              <div className="mt-9 border-t border-border pt-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-section-title font-semibold">Activity</h2>
                  {timeline.length > 5 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setActivityOpen(true)}
                    >
                      View all ({timeline.length})
                    </Button>
                  )}
                </div>
                <div className="mt-5">
                  <ActivityTimeline entries={timeline.slice(-5)} />
                </div>
              </div>
              <Dialog open={activityOpen} onOpenChange={setActivityOpen}>
                <DialogContent className="grid max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Activity history</DialogTitle>
                  </DialogHeader>
                  <div
                    className="min-h-0 overflow-y-auto pr-2"
                    role="region"
                    aria-label="Full task activity history"
                    tabIndex={0}
                  >
                    <ActivityTimeline entries={timeline} />
                  </div>
                </DialogContent>
              </Dialog>
              {selected.status !== "Cancelled" && (
                <form
                  className="mt-7 grid justify-items-start gap-3 border-t border-border pt-6"
                  onSubmit={addComment}
                >
                  <FormField
                    id="comment"
                    label="Add to the discussion"
                    required
                    className="w-full"
                  >
                    <Textarea
                      id="comment"
                      autoResize
                      aria-required="true"
                      maxLength={2000}
                      placeholder="Write a comment…"
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                    />
                  </FormField>
                  <Button
                    variant="primary"
                    type="submit"
                    disabled={!comment.trim() || postingComment}
                  >
                    {postingComment ? "Posting…" : "Post comment"}
                  </Button>
                </form>
              )}
            </section>
            <aside className="row-start-1 border-b border-border pb-6 lg:row-auto lg:border-b-0 lg:border-l lg:pb-0 lg:pl-6">
              <h2
                ref={workflowHeadingRef}
                tabIndex={-1}
                className="text-section-title font-semibold outline-none"
              >
                Details
              </h2>
              <dl className="mt-4 grid grid-cols-[minmax(90px,0.8fr)_minmax(0,1.2fr)] gap-x-3 gap-y-4 text-sm">
                <dt className="text-muted-foreground">Assignee</dt>
                <dd className="flex min-w-0 items-center gap-2 font-medium">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-avatar-bg text-[9px] font-bold text-avatar-foreground">
                    {selected.assignee
                      .split(" ")
                      .map((part) => part[0])
                      .join("")}
                  </span>
                  <span className="truncate">{selected.assignee}</span>
                </dd>
                <dt className="text-muted-foreground">Created by</dt>
                <dd className="truncate font-medium">{selected.creator}</dd>
                <dt className="text-muted-foreground">Priority</dt>
                <dd>
                  <Badge
                    variant={
                      selected.priority === "High"
                        ? "cancelled"
                        : selected.priority === "Medium"
                          ? "review"
                          : "todo"
                    }
                  >
                    {selected.priority}
                  </Badge>
                </dd>
                <dt className="text-muted-foreground">Categories</dt>
                <dd className="font-medium">
                  {selected.categories.join(", ")}
                </dd>
                <dt className="text-muted-foreground">Due date</dt>
                <dd className="font-medium">{selected.due || "No due date"}</dd>
              </dl>
              <div className="mt-6">
                <div className="grid gap-2">
                  {selected.status === "To do" &&
                    selected.assigneeId === currentUser?.id && (
                      <Button
                        variant="primary"
                        className="w-full"
                        disabled={workflowPending}
                        onClick={() => transition("start")}
                      >
                        Start task
                      </Button>
                    )}
                  {selected.status === "In progress" &&
                    selected.assigneeId === currentUser?.id && (
                      <Button
                        variant="primary"
                        className="w-full"
                        disabled={workflowPending}
                        onClick={(event) => requestTransition(event, "submit")}
                      >
                        Submit for review
                      </Button>
                    )}
                  {selected.status === "In review" &&
                    (selected.creator === currentUser?.name ||
                      currentUser?.role === "ADMIN") && (
                      <Button
                        variant="primary"
                        className="w-full"
                        disabled={workflowPending}
                        onClick={(event) => requestTransition(event, "approve")}
                      >
                        Approve task
                      </Button>
                    )}
                  {selected.status === "Done" &&
                    (selected.creator === currentUser?.name ||
                      currentUser?.role === "ADMIN") && (
                      <Button
                        variant="outline"
                        className="w-full"
                        disabled={workflowPending}
                        onClick={(event) => requestTransition(event, "reopen")}
                      >
                        Reopen task
                      </Button>
                    )}
                </div>
                {!["Done", "Cancelled"].includes(selected.status) &&
                  (selected.creator === currentUser?.name ||
                    currentUser?.role === "ADMIN") && (
                    <div className="mt-2 flex justify-center">
                      <Button
                        variant="link"
                        className="justify-center px-0 text-destructive hover:text-destructive-hover"
                        disabled={workflowPending}
                        onClick={(event) => requestTransition(event, "cancel")}
                      >
                        Cancel task
                      </Button>
                    </div>
                  )}
                {selected.status === "In review" &&
                  (selected.creator === currentUser?.name ||
                    currentUser?.role === "ADMIN") && (
                    <Button
                      variant="outline"
                      className="w-full"
                      disabled={workflowPending}
                      onClick={(event) => requestTransition(event, "reject")}
                    >
                      Request changes
                    </Button>
                  )}
              </div>
            </aside>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-[1500px] px-5 py-7 md:px-10 md:py-10">
          <div className="flex min-h-10 flex-wrap items-start justify-between gap-5">
            <h1 className="text-page-title font-semibold tracking-[-0.035em]">
              Tasks
            </h1>
            <Button
              variant="primary"
              className="shrink-0"
              onClick={openNewTask}
            >
              <Plus className="size-4" aria-hidden="true" />
              New task
            </Button>
          </div>
          <TaskControls
            state={list}
            categoryChoices={categories.map((category) => category.name)}
            setState={(next) => {
              setList(next);
              setPage(1);
            }}
          />
          <div className="mt-4">
            {taskListError ? (
              <div
                role="alert"
                className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
              >
                {taskListError}
              </div>
            ) : null}
            <TaskTable
              tasks={tasks}
              state={list}
              setState={(next) => {
                setList(next);
                setPage(1);
              }}
              page={page}
              setPage={setPage}
              totalItems={taskListMeta.totalItems}
              totalPages={taskListMeta.totalPages}
              loading={taskListLoading}
              currentUserId={currentUser?.id ?? null}
              currentUserRole={currentUser?.role ?? null}
              onOpenTask={openTask}
              onEditTask={editTask}
              onDeleteTask={deleteTaskFromList}
              onCreateTask={openNewTask}
            />
          </div>
        </div>
      )}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !deletingTask) setDeleteOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Delete task?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This task will be hidden from the task list.
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={deletingTask}
              onClick={() => setDeleteOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingTask}
              aria-busy={deletingTask}
              onClick={removeTask}
            >
              {deletingTask ? "Deleting…" : "Delete task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open && !workflowPending) closeAction();
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          {confirmation && (
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!action) return;
                transition(
                  action,
                  confirmation.reasonRequired ? reason : undefined,
                );
              }}
            >
              <DialogHeader>
                <DialogTitle>{confirmation.title}</DialogTitle>
              </DialogHeader>
              <DialogDescription className="text-sm text-muted-foreground">
                This will move the task to{" "}
                <strong>{confirmation.nextStatus}</strong>.
              </DialogDescription>
              {confirmation.reasonRequired && (
                <FormField
                  id="action-reason"
                  label="Reason"
                  required
                  error={
                    reason.trim().length > 1000
                      ? "Reason must be no more than 1000 characters."
                      : undefined
                  }
                >
                  <Textarea
                    id="action-reason"
                    autoFocus
                    autoResize
                    value={reason}
                    minLength={5}
                    maxLength={1000}
                    aria-required="true"
                    aria-invalid={
                      reason.trim().length < 5 || reason.trim().length > 1000
                    }
                    aria-describedby={
                      reason.trim().length > 1000
                        ? "action-reason-hint"
                        : undefined
                    }
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Add the reason"
                  />
                </FormField>
              )}
              {workflowError && (
                <p role="alert" className="text-sm text-destructive">
                  {workflowError}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={workflowPending}
                  onClick={closeAction}
                >
                  Go back
                </Button>
                <Button
                  type="submit"
                  variant={action === "cancel" ? "destructive" : "primary"}
                  disabled={
                    workflowPending ||
                    (confirmation.reasonRequired &&
                      (reason.trim().length < 5 || reason.trim().length > 1000))
                  }
                  aria-busy={workflowPending}
                >
                  {workflowPending ? "Working…" : confirmation.confirm}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
