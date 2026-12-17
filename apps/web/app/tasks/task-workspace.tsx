"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Check,
  ChevronRight,
  Menu,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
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
import { countMatchingTasks, TaskTable } from "../task-table";
import { taskAuditLabel } from "../task-timeline-label";
import { createTaskViewDeduper, trackEvent } from "@/lib/events";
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
  assignee: { id: string; name: string };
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
    draft.assignee !== original.assignee ||
    draft.priority !== original.priority ||
    draft.due !== original.due ||
    draftCategories.length !== originalCategories.length ||
    draftCategories.some(
      (category, index) => category !== originalCategories[index],
    )
  );
}

export default function TaskWorkspace() {
  const pathname = usePathname();
  const router = useRouter();
  const isCreateRoute = pathname === "/tasks/new";
  const isEditRoute = pathname.endsWith("/edit");
  const routeTaskId = pathname.match(/^\/tasks\/([^/]+)/)?.[1];
  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    role: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [list, setList, listReady] = useListState();
  const page = list.page;
  const setPage = (nextPage: number) =>
    setList((current) => ({ ...current, page: nextPage }));
  const [selected, setSelected] = useState<Task | null>(null);
  const [draft, setDraft] = useState<Task | null>(null);
  const [errors, setErrors] = useState(false);
  const [menu, setMenu] = useState(false);
  const [comment, setComment] = useState("");
  const [timeline, setTimeline] = useState<ApiTimelineEntry[]>([]);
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
  const sidebarRef = useRef<HTMLElement>(null);
  const firstNavRef = useRef<HTMLButtonElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const previousMenuRef = useRef(false);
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
  });
  searchContextRef.current = {
    filters: list.filters,
    view: list.view,
    search: list.search,
    tasks,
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
        search: currentSearch,
        tasks: currentTasks,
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
          matchedCount: countMatchingTasks(currentTasks, {
            search: currentSearch,
            filters,
            view: selectedView,
          }),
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
        matchedCount: countMatchingTasks(tasks, {
          search: list.search,
          filters: list.filters,
          view: list.view,
        }),
      },
    });
  }, [list.filters, list.search, list.view, tasks, listReady]);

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
    creator: t.creator.name,
    categories: t.categories.map((c) => c.category.name),
    categoryIds: t.categories.map((c) => c.category.id),
    due: t.dueDate?.slice(0, 10) ?? "",
    created: t.createdAt.slice(0, 10),
    version: t.version,
  });
  const hasDraftChanges = draft ? taskDraftHasChanges(draft, selected) : false;
  async function refreshTasks() {
    const r = await fetch("/api/tasks");
    if (r.status === 401) {
      location.assign("/login");
      return;
    }
    if (!r.ok) throw new Error("Unable to refresh tasks");
    const data: { data: ApiTask[] } = await r.json();
    setTasks(data.data.map(displayTask));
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
      await refreshTasksRef.current();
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

  useEffect(() => {
    if (menu) firstNavRef.current?.focus();
    else if (previousMenuRef.current) menuTriggerRef.current?.focus();
    previousMenuRef.current = menu;
  }, [menu]);

  function handleSidebarKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (!menu) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenu(false);
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      sidebarRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ) || [],
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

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
    const assignee = users.find((u) => u.name === draft.assignee);
    const categoryIds = draft.categories
      .map((n) => categories.find((c) => c.name === n)?.id)
      .filter((id): id is string => Boolean(id));
    if (
      draft.title.trim().length < 3 ||
      !draft.description.trim() ||
      !assignee ||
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
      assigneeId: assignee.id,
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
      router.push(`/tasks/${saved.id}`);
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
    <div className="min-h-screen bg-background text-foreground">
      {menu && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-foreground/30 md:hidden"
          onClick={() => setMenu(false)}
        />
      )}
      <aside
        id="main-navigation"
        ref={sidebarRef}
        role={menu ? "dialog" : undefined}
        aria-modal={menu || undefined}
        aria-labelledby={menu ? "main-navigation-title" : undefined}
        onKeyDown={handleSidebarKeyDown}
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-border bg-sidebar px-4 py-7 transition-transform md:translate-x-0 ${menu ? "visible translate-x-0" : "invisible -translate-x-full md:visible"}`}
        aria-label="Main navigation"
      >
        <div
          id="main-navigation-title"
          className="flex items-center gap-2.5 px-2 text-[19px] font-bold"
        >
          <span className="grid size-[30px] place-items-center rounded-[9px] bg-primary text-xl text-primary-foreground">
            w
          </span>
          Workboard
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto md:hidden"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          >
            <X className="size-5" />
          </Button>
        </div>
        <div className="mt-10 mb-8 flex items-center gap-2.5 rounded-lg border border-border bg-card p-2.5">
          <span className="grid size-[34px] place-items-center rounded-lg bg-accent font-bold text-accent-foreground">
            W
          </span>
          <span className="block text-label font-semibold">Workspace</span>
        </div>
        <div className="mb-2.5 px-3 text-[11px] font-bold tracking-[0.08em] text-muted-foreground">
          WORKSPACE
        </div>
        <nav aria-label="Workspace" className="grid gap-1">
          <button
            ref={firstNavRef}
            type="button"
            className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-left font-semibold transition-colors ${!selected ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"}`}
            aria-current={!selected ? "page" : undefined}
            onClick={() => {
              const returnUrl = getTaskListReturnUrl();
              if (`${location.pathname}${location.search}` !== returnUrl)
                router.push(returnUrl);
              setMenu(false);
            }}
          >
            <span aria-hidden="true" className="text-base">
              ▤
            </span>
            Tasks
          </button>
          <button
            type="button"
            className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-left font-semibold text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            onClick={() => {
              router.push("/categories");
              setMenu(false);
            }}
          >
            <span aria-hidden="true" className="text-base">
              ▦
            </span>
            Categories
          </button>
          <button
            type="button"
            className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-left font-semibold text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            onClick={() => {
              router.push("/employees");
              setMenu(false);
            }}
          >
            <span aria-hidden="true" className="text-base">
              ♙
            </span>
            Employees
          </button>
          <button
            type="button"
            className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-left font-semibold transition-colors ${list.view === "Awaiting review" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"}`}
            aria-current={list.view === "Awaiting review" ? "page" : undefined}
            onClick={() => {
              const query = serializeListState({
                ...list,
                view: "Awaiting review",
                page: 1,
              });
              router.push(`/tasks${query ? `?${query}` : ""}`);
              setMenu(false);
            }}
          >
            <span aria-hidden="true" className="text-base">
              ◉
            </span>
            Reviews
          </button>
          {currentUser?.role === "ADMIN" && (
            <button
              type="button"
              className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-left font-semibold text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
              onClick={() => {
                router.push("/events");
                setMenu(false);
              }}
            >
              <span aria-hidden="true" className="text-base">
                ◷
              </span>
              Events
            </button>
          )}
        </nav>
        <div className="mt-auto flex items-center gap-2.5 border-t border-border px-1 pt-5">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-avatar-bg text-[11px] font-bold text-avatar-foreground">
            MC
          </span>
          <span className="text-label font-semibold">
            {currentUser?.name ?? "Workboard"}
          </span>
          <Button
            className="ml-auto"
            variant="ghost"
            size="sm"
            disabled={loggingOut}
            onClick={logout}
          >
            {loggingOut ? "Signing out…" : "Log out"}
          </Button>
        </div>
      </aside>

      <main className="md:ml-60" inert={menu}>
        <div className="flex h-16 items-center gap-3 border-b border-border px-4 md:hidden">
          <Button
            ref={menuTriggerRef}
            variant="ghost"
            size="icon-sm"
            aria-label="Open navigation"
            aria-haspopup="dialog"
            aria-expanded={menu}
            aria-controls="main-navigation"
            onClick={() => setMenu(true)}
          >
            <Menu className="size-5" />
          </Button>
          <strong>Workboard</strong>
          {!selected && (
            <Button
              variant="primary"
              size="sm"
              className="ml-auto"
              onClick={openNewTask}
            >
              <Plus className="size-4" aria-hidden="true" />
              New task
            </Button>
          )}
        </div>
        <div className="flex h-11 items-center justify-between border-b border-border px-5 text-label text-muted-foreground md:h-16 md:px-10">
          <div className="flex items-center gap-2.5">
            <span>Workspace</span>
            <ChevronRight
              className="size-3.5 text-muted-foreground/70"
              aria-hidden="true"
            />
            <span>Tasks{selected ? " / Detail" : ""}</span>
          </div>
          <span className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
            {error || "Tasks"}
          </span>
        </div>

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
                className="grid gap-4 pt-4 min-[521px]:grid-cols-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <FormField
                  id="task-title"
                  label="Task title"
                  required
                  className="min-[521px]:col-span-2"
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
                  className="min-[521px]:col-span-2"
                  error={
                    errors && !draft.description.trim()
                      ? "Add a description."
                      : undefined
                  }
                >
                  <Textarea
                    id="task-description"
                    className="min-h-[88px]"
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
                    errors && !draft.assignee
                      ? "Select an assignee."
                      : undefined
                  }
                >
                  <SearchableSelect
                    id="task-assignee"
                    label="Assignee"
                    options={users.map((u) => u.name)}
                    value={draft.assignee}
                    required
                    invalid={errors && !draft.assignee}
                    describedBy={
                      errors && !draft.assignee
                        ? "task-assignee-hint"
                        : undefined
                    }
                    onChange={(value) =>
                      setDraft({ ...draft, assignee: value as string })
                    }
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
                  className="min-[521px]:col-span-2"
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
                      (draft.categories.length < 1 ||
                        draft.categories.length > 5)
                    }
                    describedBy={
                      errors &&
                      (draft.categories.length < 1 ||
                        draft.categories.length > 5)
                        ? "task-categories-hint"
                        : undefined
                    }
                    onChange={(value) =>
                      setDraft({ ...draft, categories: value as string[] })
                    }
                  />
                </FormField>
                <FormField
                  id="task-due"
                  label="Due date"
                  className="min-[521px]:col-span-2"
                >
                  <DatePicker
                    id="task-due"
                    value={draft.due}
                    onChange={(due) => setDraft({ ...draft, due })}
                  />
                </FormField>
                <div className="mt-1 flex justify-end gap-2 border-t border-border pt-3 min-[521px]:col-span-2">
                  <Button
                    type="button"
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
                <h2 className="text-section-title font-semibold">
                  Description
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-foreground">
                  {selected.description}
                </p>
                <div className="mt-9 border-t border-border pt-6">
                  <h2 className="text-section-title font-semibold">Activity</h2>
                  <div className="mt-5 grid gap-5">
                    {timeline.map((entry, index) => {
                      const item = entry.item;
                      const isComment = entry.kind === "comment";
                      const actor = isComment
                        ? item.author?.name
                        : item.actor?.name;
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
                          <div>
                            <p>
                              <strong>{actor ?? "Workboard"}</strong>
                              {isComment
                                ? " commented"
                                : ` ${taskAuditLabel(item.action)}`}
                            </p>
                            {isComment && (
                              <p className="mt-1 text-foreground">
                                {item.content}
                              </p>
                            )}
                            {!isComment && item.reason && (
                              <p className="mt-1 text-foreground">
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
                    {timeline.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        No activity yet.
                      </p>
                    )}
                  </div>
                </div>
                {selected.status !== "Cancelled" && (
                  <form
                    className="mt-7 grid justify-items-start gap-3 border-t border-border pt-6"
                    onSubmit={addComment}
                  >
                    <label htmlFor="comment" className="text-sm font-semibold">
                      Add to the discussion
                    </label>
                    <Textarea
                      id="comment"
                      className="min-h-[88px]"
                      autoResize
                      placeholder="Write a comment…"
                      value={comment}
                      onChange={(event) => setComment(event.target.value)}
                    />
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
                  <dd className="font-medium">
                    {selected.due || "No due date"}
                  </dd>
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
                          onClick={(event) =>
                            requestTransition(event, "submit")
                          }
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
                          onClick={(event) =>
                            requestTransition(event, "approve")
                          }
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
                          onClick={(event) =>
                            requestTransition(event, "reopen")
                          }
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
                          onClick={(event) =>
                            requestTransition(event, "cancel")
                          }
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
            <div className="flex items-start justify-between gap-5">
              <div>
                <h1 className="text-page-title font-semibold tracking-[-0.035em]">
                  Tasks
                </h1>
              </div>
              <Button
                variant="primary"
                className="hidden shrink-0 md:inline-flex"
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
              <TaskTable
                tasks={tasks}
                state={list}
                setState={(next) => {
                  setList(next);
                  setPage(1);
                }}
                page={page}
                setPage={setPage}
                onOpenTask={openTask}
                onCreateTask={openNewTask}
              />
            </div>
          </div>
        )}
      </main>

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
                  description="Enter 5–1000 characters."
                  error={
                    reason.trim().length > 1000
                      ? "Reason must be no more than 1000 characters."
                      : undefined
                  }
                >
                  <Textarea
                    id="action-reason"
                    autoFocus
                    value={reason}
                    minLength={5}
                    maxLength={1000}
                    aria-required="true"
                    aria-invalid={
                      reason.trim().length > 0 && reason.trim().length < 5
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
    </div>
  );
}
