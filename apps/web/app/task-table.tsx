"use client";

import { useMemo, useState } from "react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  functionalUpdate,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnVisibilityState,
  type PaginationState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/controls";
import type { Task } from "./mock-data";
import {
  columns as optionalColumns,
  matches,
  type Condition,
  type ListState,
} from "./task-controls";

const taskTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

const statusOrder = ["To do", "In progress", "In review", "Done", "Cancelled"];
const priorityOrder = ["Low", "Medium", "High"];
const statusVariant: Record<
  string,
  "todo" | "progress" | "review" | "done" | "cancelled"
> = {
  "To do": "todo",
  "In progress": "progress",
  "In review": "review",
  Done: "done",
  Cancelled: "cancelled",
};
const priorityVariant: Record<string, "todo" | "review" | "cancelled"> = {
  Low: "todo",
  Medium: "review",
  High: "cancelled",
};

function TaskStatus({ value }: { value: string }) {
  return <Badge variant={statusVariant[value] || "outline"}>{value}</Badge>;
}

function TaskPriority({ value }: { value: string }) {
  return <Badge variant={priorityVariant[value] || "outline"}>{value}</Badge>;
}

function TaskDate({ value }: { value: string | undefined }) {
  return value ? (
    <time dateTime={value}>{value}</time>
  ) : (
    <span className="text-muted-foreground">—</span>
  );
}

function isTaskMatch(
  task: Task,
  search: string,
  filters: Condition[],
  view: string,
) {
  const matchesSearch =
    !search ||
    Object.values(task).join(" ").toLowerCase().includes(search.toLowerCase());
  const matchesView =
    view === "All tasks" ||
    (view === "Assigned to me" && task.assignee === "Maya Chen") ||
    (view === "Created by me" && task.creator === "Maya Chen") ||
    (view === "Awaiting review" &&
      task.creator === "Maya Chen" &&
      task.status === "In review");
  return matchesView && matchesSearch && matches(task, filters);
}

export function countMatchingTasks(
  tasks: Task[],
  state: Pick<ListState, "search" | "filters" | "view">,
) {
  return tasks.filter((task) =>
    isTaskMatch(task, state.search, state.filters, state.view),
  ).length;
}

const columnHelper = createColumnHelper<typeof taskTableFeatures, Task>();
function createTaskColumns() {
  return columnHelper.columns([
    columnHelper.accessor("title", {
      id: "title",
      header: "Task",
      enableGlobalFilter: false,
      cell: ({ row }) => (
        <div className="min-w-56">
          <span className="block truncate font-semibold text-foreground">
            {row.original.title}
          </span>
        </div>
      ),
    }),
    columnHelper.accessor("status", {
      header: "Status",
      sortFn: (rowA, rowB, id) =>
        statusOrder.indexOf(rowA.getValue(id)) -
        statusOrder.indexOf(rowB.getValue(id)),
      cell: (info) => <TaskStatus value={info.getValue()} />,
    }),
    columnHelper.accessor("priority", {
      header: "Priority",
      sortFn: (rowA, rowB, id) =>
        priorityOrder.indexOf(rowA.getValue(id)) -
        priorityOrder.indexOf(rowB.getValue(id)),
      cell: (info) => <TaskPriority value={info.getValue()} />,
    }),
    columnHelper.accessor("assignee", { header: "Assignee" }),
    columnHelper.accessor("creator", { header: "Creator" }),
    columnHelper.accessor((task) => task.categories.join(", "), {
      id: "categories",
      header: "Categories",
      enableSorting: false,
    }),
    columnHelper.accessor((task) => task.due || undefined, {
      id: "due",
      header: "Due date",
      sortUndefined: "last",
      cell: (info) => <TaskDate value={info.getValue()} />,
    }),
    columnHelper.accessor("created", {
      id: "created",
      header: "Created date",
      sortFn: (rowA, rowB, id) =>
        String(rowA.getValue(id)).localeCompare(String(rowB.getValue(id))) ||
        String(rowA.original.id).localeCompare(String(rowB.original.id)),
      cell: (info) => <TaskDate value={info.getValue()} />,
    }),
  ]);
}

export function TaskTable({
  tasks,
  state,
  setState,
  page,
  setPage,
  totalItems,
  totalPages,
  loading,
  currentUserId,
  currentUserRole,
  onOpenTask,
  onEditTask,
  onDeleteTask,
  onCreateTask,
}: {
  tasks: Task[];
  state: ListState;
  setState: React.Dispatch<React.SetStateAction<ListState>>;
  page: number;
  setPage: (page: number) => void;
  totalItems: number;
  totalPages: number;
  loading: boolean;
  currentUserId: string | null;
  currentUserRole: "ADMIN" | "EMPLOYEE" | null;
  onOpenTask: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => Promise<void>;
  onCreateTask: () => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<Task | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const taskColumns = useMemo(() => createTaskColumns(), []);
  const visibility: ColumnVisibilityState = Object.fromEntries([
    ["title", true],
    ["status", state.visible.includes("Status")],
    ["priority", state.visible.includes("Priority")],
    ["assignee", state.visible.includes("Assignee")],
    ["creator", state.visible.includes("Creator")],
    ["categories", state.visible.includes("Categories")],
    ["due", state.visible.includes("Due date")],
    ["created", state.visible.includes("Created date")],
  ]);
  const pagination: PaginationState = {
    pageIndex: 0,
    pageSize: state.size,
  };
  const table = useTable({
    features: taskTableFeatures,
    columns: taskColumns,
    data: tasks,
    state: {
      columnVisibility: visibility,
      pagination,
      globalFilter: {
        search: "",
        filters: [],
        view: "All tasks",
      },
    },
    onColumnVisibilityChange: (updater) => {
      const next = functionalUpdate(updater, visibility);
      setState((current) => ({
        ...current,
        visible: optionalColumns.filter(
          (label) => next[label.toLowerCase().replace(" date", "")] ?? true,
        ),
      }));
    },
    onPaginationChange: (updater) => {
      const next = functionalUpdate(updater, pagination);
      if (next.pageSize !== state.size) {
        setState((current) => ({ ...current, size: next.pageSize }));
        setPage(1);
      } else setPage(next.pageIndex + 1);
    },
    getColumnCanGlobalFilter: () => true,
    globalFilterFn: (_row, _columnId, filterValue) => {
      const value = filterValue as {
        search: string;
        filters: Condition[];
        view: string;
      };
      return isTaskMatch(
        _row.original,
        value.search,
        value.filters,
        value.view,
      );
    },
  });

  const pageRows = table.getRowModel().rows;
  const hasManageablePageTask = pageRows.some(
    (row) =>
      (currentUserRole === "ADMIN" ||
        (currentUserId && row.original.creatorId === currentUserId)) &&
      row.original.status !== "Cancelled",
  );
  const total = totalItems;
  const sortIcon = (direction: false | "asc" | "desc") =>
    direction === "asc" ? (
      <ArrowUp className="size-3.5" aria-hidden="true" />
    ) : direction === "desc" ? (
      <ArrowDown className="size-3.5" aria-hidden="true" />
    ) : (
      <ArrowUpDown className="size-3.5 opacity-50" aria-hidden="true" />
    );

  function toggleSort(id: string) {
    const next =
      state.sort !== id
        ? "asc"
        : state.direction === "asc"
          ? "desc"
          : "default";
    setState((current) => ({
      ...current,
      sort: next === "default" ? "default" : id,
      direction: next,
    }));
    setPage(1);
  }

  return (
    <section aria-label="Task results">
      {loading ? (
        <div
          className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground"
          role="status"
        >
          Loading tasks…
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label="Task results. Scroll vertically and horizontally to view all rows and columns."
            className="max-h-[calc(100dvh-23rem)] overscroll-contain overflow-x-auto overflow-y-auto rounded-xl border border-border bg-card focus-visible:border-ring md:max-h-[calc(100dvh-24rem)]"
          >
            <table className="w-full min-w-[800px] border-collapse text-left whitespace-nowrap">
              <thead className="bg-secondary/65 text-xs font-semibold text-muted-foreground">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} className="border-b border-border">
                    {group.headers.map((header) => {
                      const column = header.column;
                      const activeSort =
                        state.sort === column.id
                          ? state.direction === "default"
                            ? false
                            : state.direction
                          : state.sort === "default" && column.id === "created"
                            ? "desc"
                            : false;
                      const ariaSort =
                        state.sort === column.id ||
                        (state.sort === "default" && column.id === "created")
                          ? activeSort === "asc"
                            ? "ascending"
                            : activeSort === "desc"
                              ? "descending"
                              : "none"
                          : "none";
                      return (
                        <th
                          key={header.id}
                          scope="col"
                          aria-sort={ariaSort}
                          className="sticky top-0 z-20 h-11 bg-secondary px-4 font-semibold"
                        >
                          {header.isPlaceholder ? null : column.getCanSort() ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 rounded-sm border border-transparent outline-none hover:text-foreground focus-visible:border-ring"
                              onClick={() => toggleSort(column.id)}
                              aria-label={`Sort by ${String(column.columnDef.header)}${activeSort ? `, ${activeSort === "asc" ? "ascending" : "descending"}` : ""}`}
                            >
                              <table.FlexRender header={header} />
                              {sortIcon(activeSort)}
                            </button>
                          ) : (
                            <table.FlexRender header={header} />
                          )}
                        </th>
                      );
                    })}
                    <th
                      scope="col"
                      className="relative h-11 w-px whitespace-nowrap px-4 text-right font-semibold sticky right-0 top-0 z-30 bg-secondary before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-['']"
                    >
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                ))}
              </thead>
              <tbody>
                {pageRows.map((row) => {
                  const canManageTask =
                    (currentUserRole === "ADMIN" ||
                      (currentUserId &&
                        row.original.creatorId === currentUserId)) &&
                    row.original.status !== "Cancelled";
                  return (
                    <tr
                      key={row.id}
                      className="group border-b border-border/80 transition-colors last:border-0 hover:bg-secondary/45"
                    >
                      {row.getVisibleCells().map((cell, index) => (
                        <td
                          key={cell.id}
                          className="h-[54px] max-w-64 px-4 py-2 text-sm"
                        >
                          {index === 0 ? (
                            <table.FlexRender cell={cell} />
                          ) : (
                            <table.FlexRender cell={cell} />
                          )}
                        </td>
                      ))}
                      <td className="relative h-[54px] w-px whitespace-nowrap px-4 py-2 text-right sticky right-0 z-10 bg-card before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-[''] group-hover:bg-secondary">
                        <div
                          className={
                            hasManageablePageTask
                              ? "grid grid-cols-[repeat(3,2rem)] justify-end gap-1.5"
                              : "flex justify-end gap-1.5"
                          }
                        >
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className="border-status-progress/30 bg-status-progress-bg text-status-progress hover:bg-status-progress-bg hover:text-status-progress"
                            aria-label={`View details for ${row.original.title}`}
                            title="View task details"
                            onClick={() => onOpenTask(row.original)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                          </Button>
                          {canManageTask ? (
                            <Button
                              size="icon-sm"
                              variant="outline"
                              className="border-status-review/30 bg-status-review-bg text-status-review hover:bg-status-review-bg hover:text-status-review"
                              aria-label={`Edit ${row.original.title}`}
                              title="Edit task"
                              onClick={() => onEditTask(row.original)}
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </Button>
                          ) : hasManageablePageTask ? (
                            <span className="size-8" aria-hidden="true" />
                          ) : null}
                          {canManageTask ? (
                            <Button
                              size="icon-sm"
                              variant="outline"
                              className="border-status-cancelled/30 bg-status-cancelled-bg text-destructive hover:bg-status-cancelled-bg hover:text-destructive"
                              aria-label={`Delete ${row.original.title}`}
                              title="Delete task"
                              onClick={() => {
                                setDeleteError("");
                                setPendingDelete(row.original);
                              }}
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </Button>
                          ) : hasManageablePageTask ? (
                            <span className="size-8" aria-hidden="true" />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!total && (
              <div className="px-6 py-12 text-center">
                {tasks.length === 0 &&
                !state.search &&
                !state.filters.length &&
                state.view === "All tasks" ? (
                  <>
                    <h2 className="text-base font-semibold">No tasks yet</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Create a task to get work moving.
                    </p>
                    <Button className="mt-4" onClick={onCreateTask}>
                      Create task
                    </Button>
                  </>
                ) : (
                  <>
                    <h2 className="text-base font-semibold">No tasks found</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Try a different search or clear your filters.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() => {
                        setState((current) => ({
                          ...current,
                          view: "All tasks",
                          search: "",
                          filters: [],
                        }));
                        setPage(1);
                      }}
                    >
                      View all tasks
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
          <Dialog
            open={!!pendingDelete}
            onOpenChange={(open) => {
              if (!open && !deleting) {
                setPendingDelete(null);
                setDeleteError("");
              }
            }}
          >
            <DialogContent className="sm:max-w-[440px]">
              <DialogHeader>
                <DialogTitle>Delete task?</DialogTitle>
                <DialogDescription>
                  {pendingDelete?.title} will be hidden from the task list.
                </DialogDescription>
              </DialogHeader>
              {deleteError && (
                <p role="alert" className="text-sm text-destructive">
                  {deleteError}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setPendingDelete(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleting}
                  aria-busy={deleting}
                  onClick={async () => {
                    if (!pendingDelete || deleting) return;
                    setDeleting(true);
                    setDeleteError("");
                    try {
                      await onDeleteTask(pendingDelete);
                      setPendingDelete(null);
                    } catch (cause) {
                      setDeleteError(
                        cause instanceof Error
                          ? cause.message
                          : "Unable to delete task.",
                      );
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  {deleting ? "Deleting…" : "Delete task"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <div className="flex flex-col gap-3 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              Showing {pageRows.length} of {total} tasks
            </span>
            <div className="flex flex-wrap items-center gap-3 sm:justify-end">
              <label className="inline-flex items-center gap-2 whitespace-nowrap">
                <span>Rows per page</span>
                <Select
                  value={String(state.size)}
                  onValueChange={(value) => table.setPageSize(Number(value))}
                >
                  <SelectTrigger
                    aria-label="Rows per page"
                    className="h-9 min-w-[68px] rounded-md px-2.5"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    style={{
                      width: "var(--radix-select-trigger-width)",
                      minWidth: "var(--radix-select-trigger-width)",
                      maxWidth: "var(--radix-select-trigger-width)",
                    }}
                  >
                    {[10, 20, 50].map((size) => (
                      <SelectItem
                        key={size}
                        value={String(size)}
                        showIndicator={false}
                        className="mb-1 min-h-9 cursor-pointer px-2 py-1.5"
                      >
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <Button
                variant="ghost"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>
                Page {page} of {Math.max(1, totalPages)}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
