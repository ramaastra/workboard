"use client";

import { useMemo } from "react";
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
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Button,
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
function createTaskColumns(onOpenTask: (task: Task) => void) {
  return columnHelper.columns([
    columnHelper.accessor("title", {
      id: "title",
      header: "Task",
      enableGlobalFilter: false,
      cell: ({ row }) => (
        <div className="min-w-56">
          <Button
            variant="link"
            className="h-auto min-h-0 max-w-full justify-start text-left font-semibold text-foreground"
            onClick={(event) => {
              event.stopPropagation();
              onOpenTask(row.original);
            }}
          >
            <span className="truncate">{row.original.title}</span>
          </Button>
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
  onOpenTask,
  onCreateTask,
}: {
  tasks: Task[];
  state: ListState;
  setState: React.Dispatch<React.SetStateAction<ListState>>;
  page: number;
  setPage: (page: number) => void;
  onOpenTask: (task: Task) => void;
  onCreateTask: () => void;
}) {
  const taskColumns = useMemo(
    () => createTaskColumns(onOpenTask),
    [onOpenTask],
  );
  const sorting: SortingState =
    state.sort === "default"
      ? [{ id: "created", desc: true }]
      : [{ id: state.sort, desc: state.direction === "desc" }];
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
    pageIndex: page - 1,
    pageSize: state.size,
  };
  const table = useTable({
    features: taskTableFeatures,
    columns: taskColumns,
    data: tasks,
    state: {
      sorting,
      columnVisibility: visibility,
      pagination,
      globalFilter: {
        search: state.search,
        filters: state.filters,
        view: state.view,
      },
    },
    onSortingChange: () => {},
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
  const total = table.getFilteredRowModel().rows.length;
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
      <div
        data-slot="task-results-scroll"
        tabIndex={0}
        role="region"
        aria-label="Task results. Scroll horizontally to view additional columns."
        className="overflow-x-auto rounded-xl border border-border bg-card focus-visible:border-ring"
      >
        <table className="w-full min-w-[800px] border-collapse text-left whitespace-nowrap">
          <thead className="bg-secondary/65 text-xs font-semibold text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="border-b border-border">
                {group.headers.map((header) => {
                  const column = header.column;
                  const sorted = column.getIsSorted();
                  const activeSort = state.sort === column.id ? sorted : false;
                  const ariaSort =
                    state.sort === column.id
                      ? sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : "none"
                      : "none";
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={ariaSort}
                      className="h-11 px-4 font-semibold"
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
              </tr>
            ))}
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr
                key={row.id}
                tabIndex={0}
                aria-label={`Open task: ${row.original.title}`}
                className="cursor-pointer border-b border-border/80 transition-colors last:border-0 hover:bg-secondary/45 focus-visible:outline-none focus-visible:border-ring"
                onClick={() => onOpenTask(row.original)}
                onKeyDown={(event) => {
                  if (
                    event.target === event.currentTarget &&
                    (event.key === "Enter" || event.key === " ")
                  ) {
                    event.preventDefault();
                    onOpenTask(row.original);
                  }
                }}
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
              </tr>
            ))}
          </tbody>
        </table>
        {!total && (
          <div className="px-6 py-12 text-center">
            {tasks.length === 0 ? (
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
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            Previous
          </Button>
          <span>
            Page {page} of {Math.max(1, table.getPageCount())}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            Next
          </Button>
        </div>
      </div>
    </section>
  );
}
