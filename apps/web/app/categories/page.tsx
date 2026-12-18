"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/ui/form-field";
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
import { EntityListToolbar } from "@/components/entity-list-toolbar";
import {
  ActiveFilterChips,
  EntityListPagination,
  SortableHeader,
} from "@/components/entity-list-controls";
import type { EntityListConfig } from "../entity-list-state";
import { useDebouncedValue } from "../use-debounced-value";
import { useEntityListState } from "../use-entity-list-state";

type Category = {
  id: string;
  name: string;
  createdAt: string;
  taskCount: number;
};
type CategoryResponse = {
  data: Category[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
};
type User = { role: "ADMIN" | "EMPLOYEE" };

const categoryColumns = ["Category", "Task count", "Created date"] as const;
const defaultCategoryColumns = ["Category", "Task count"] as const;
const categoryConfig: EntityListConfig = {
  availableColumns: categoryColumns,
  mandatoryColumn: "Category",
  filterKeys: ["usage"],
  sortKeys: ["name", "taskCount", "createdAt"],
  defaultSort: "name",
  defaultDirection: "asc",
};

export default function CategoriesPage() {
  const router = useRouter();
  const [list, setList, listReady] = useEntityListState(
    "workboard-categories-list-v1",
    categoryConfig,
  );
  const debouncedSearch = useDebouncedValue(list.search);
  const [categories, setCategories] = useState<Category[]>([]);
  const [admin, setAdmin] = useState(false);
  const [meta, setMeta] = useState<CategoryResponse["meta"]>({
    page: 1,
    pageSize: 20,
    totalItems: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [filterDraft, setFilterDraft] = useState<Record<string, string>>({});
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return null;
        }
        if (!response.ok) throw new Error("Unable to load your account.");
        return (await response.json()) as User;
      })
      .then((profile) => {
        if (profile) setAdmin(profile.role === "ADMIN");
      })
      .catch((cause: Error) => setError(cause.message));
  }, [router]);

  useEffect(() => {
    if (!listReady || debouncedSearch.trim() !== list.search.trim()) {
      if (listReady) setLoading(true);
      return;
    }
    let alive = true;
    const params = new URLSearchParams({
      page: String(list.page),
      pageSize: String(list.pageSize),
      sort: list.sort,
      direction: list.direction,
    });
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (list.filters.usage) params.set("usage", list.filters.usage);
    setLoading(true);
    setError("");
    fetch(`/api/categories?${params}`)
      .then(async (response) => {
        const body = (await response.json()) as CategoryResponse & {
          message?: string;
        };
        if (!response.ok)
          throw new Error(body.message ?? "Unable to load categories.");
        return body;
      })
      .then((body) => {
        if (!alive) return;
        setCategories(body.data);
        setMeta(body.meta);
      })
      .catch((cause: Error) => {
        if (alive) setError(cause.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [
    debouncedSearch,
    list.direction,
    list.filters.usage,
    list.page,
    list.pageSize,
    listReady,
    list.search,
    list.sort,
    refresh,
  ]);

  async function remove() {
    if (!pendingDelete) return;
    const category = pendingDelete;
    setBusyId(category.id);
    setError("");
    try {
      const response = await fetch(`/api/categories/${category.id}`, {
        method: "DELETE",
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? "Unable to delete category.");
      setPendingDelete(null);
      toast.success("Category deleted.", {
        id: `category-${category.id}-deleted`,
      });
      setRefresh((current) => current + 1);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Unable to delete category.";
      setError(message);
      toast.error(message, { id: `category-${category.id}-delete-error` });
    } finally {
      setBusyId("");
    }
  }

  function changeSort(field: string) {
    setList((current) => ({
      ...current,
      page: 1,
      direction:
        current.sort === field
          ? current.direction === "asc"
            ? "desc"
            : "asc"
          : "asc",
      sort: field,
    }));
  }

  const activeFilters = list.filters.usage
    ? [{ key: "usage", label: `Usage: ${list.filters.usage}` }]
    : [];

  return (
    <section>
      <div className="flex min-h-10 flex-wrap items-start justify-between gap-5">
        <h1 className="text-page-title font-semibold tracking-[-0.035em]">
          Categories
        </h1>
        {admin && (
          <Button asChild variant="primary" className="shrink-0">
            <Link href="/categories/new">
              <Plus className="size-4" aria-hidden="true" />
              New category
            </Link>
          </Button>
        )}
      </div>
      <EntityListToolbar
        entityLabel="Categories"
        maxSearchLength={100}
        search={list.search}
        onSearchChange={(search) =>
          setList((current) => ({ ...current, search, page: 1 }))
        }
        filters={
          list.columns.includes("Task count") ? (
            <FormField id="category-usage-filter" label="Usage">
              <Select
                value={filterDraft.usage || "all"}
                onValueChange={(usage) =>
                  setFilterDraft((current) => ({
                    ...current,
                    usage: usage === "all" ? "" : usage,
                  }))
                }
              >
                <SelectTrigger id="category-usage-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  <SelectItem value="used">Used</SelectItem>
                  <SelectItem value="unused">Unused</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          ) : null
        }
        filterCount={activeFilters.length}
        onFilterOpen={() => setFilterDraft({ ...list.filters })}
        onApplyFilters={(event) => {
          event.preventDefault();
          setList((current) => ({
            ...current,
            page: 1,
            filters: filterDraft.usage
              ? { usage: filterDraft.usage }
              : ({} as Record<string, string>),
          }));
        }}
        onClearFilters={() => {
          setFilterDraft({});
          setList((current) => ({ ...current, page: 1, filters: {} }));
        }}
        columns={categoryColumns}
        visibleColumns={list.columns}
        defaultColumns={defaultCategoryColumns}
        mandatoryColumn="Category"
        onApplyColumns={(columns) =>
          setList((current) => ({ ...current, columns }))
        }
      />
      <ActiveFilterChips
        items={activeFilters}
        onRemove={() =>
          setList((current) => ({ ...current, page: 1, filters: {} }))
        }
      />
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/30 bg-card p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {loading ? (
        <div
          className="mt-4 rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground"
          role="status"
        >
          Loading categories…
        </div>
      ) : categories.length === 0 ? (
        <div className="mt-4 rounded-xl border border-border bg-card px-6 py-12 text-center">
          <h2 className="text-base font-semibold">
            {list.search || list.filters.usage
              ? "No categories found"
              : "No categories yet"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {list.search || list.filters.usage
              ? "Try another search or clear your filters."
              : "Create a category to organize tasks and filters."}
          </p>
        </div>
      ) : (
        <section aria-label="Category results" className="mt-4">
          <div
            tabIndex={0}
            role="region"
            aria-label="Category results. Scroll vertically and horizontally to view all rows and columns."
            aria-busy={loading}
            className="max-h-[calc(100dvh-23rem)] overscroll-contain overflow-x-auto overflow-y-auto rounded-xl border border-border bg-card focus-visible:border-ring md:max-h-[calc(100dvh-24rem)]"
          >
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
              <thead className="bg-secondary/65 text-xs font-semibold text-muted-foreground">
                <tr className="border-b border-border">
                  <SortableHeader
                    label="Category"
                    field="name"
                    sort={list.sort}
                    direction={list.direction}
                    onSort={changeSort}
                  />
                  {list.columns.includes("Task count") && (
                    <SortableHeader
                      label="Task count"
                      field="taskCount"
                      sort={list.sort}
                      direction={list.direction}
                      onSort={changeSort}
                    />
                  )}
                  {list.columns.includes("Created date") && (
                    <SortableHeader
                      label="Created date"
                      field="createdAt"
                      sort={list.sort}
                      direction={list.direction}
                      onSort={changeSort}
                    />
                  )}
                  {admin && (
                    <th
                      scope="col"
                      className="relative h-11 w-px whitespace-nowrap px-4 text-right font-semibold sticky right-0 top-0 z-30 bg-secondary before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-['']"
                    >
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr
                    key={category.id}
                    className="group border-b border-border/80 transition-colors last:border-0 hover:bg-secondary/45"
                  >
                    <td className="h-[54px] max-w-64 break-words px-4 py-2 text-sm">
                      <span className="font-semibold text-foreground">
                        {category.name}
                      </span>
                    </td>
                    {list.columns.includes("Task count") && (
                      <td className="h-[54px] px-4 py-2 text-sm">
                        {category.taskCount}
                      </td>
                    )}
                    {list.columns.includes("Created date") && (
                      <td className="h-[54px] px-4 py-2 text-sm">
                        <time dateTime={category.createdAt}>
                          {new Date(category.createdAt).toLocaleDateString()}
                        </time>
                      </td>
                    )}
                    {admin && (
                      <td className="relative h-[54px] w-px whitespace-nowrap px-4 py-2 sticky right-0 z-10 bg-card before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-[''] group-hover:bg-secondary">
                        <div className="flex justify-end gap-1.5 whitespace-nowrap">
                          <Button
                            asChild
                            size="icon-sm"
                            variant="outline"
                            className="border-status-review/30 bg-status-review-bg text-status-review hover:bg-status-review-bg hover:text-status-review"
                          >
                            <Link
                              href={`/categories/${category.id}/edit`}
                              aria-label={`Edit ${category.name}`}
                              title="Edit category"
                            >
                              <Pencil className="size-3.5" aria-hidden="true" />
                            </Link>
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className="border-status-cancelled/30 bg-status-cancelled-bg text-destructive hover:bg-status-cancelled-bg hover:text-destructive"
                            disabled={busyId === category.id}
                            aria-label={`Delete ${category.name}`}
                            title="Delete category"
                            onClick={() => setPendingDelete(category)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <EntityListPagination
        page={meta.page}
        pageSize={meta.pageSize}
        totalItems={meta.totalItems}
        shown={categories.length}
        itemLabel="categories"
        loading={loading}
        onPage={(page) => setList((current) => ({ ...current, page }))}
        onPageSize={(pageSize) =>
          setList((current) => ({ ...current, page: 1, pageSize }))
        }
      />
      <Dialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && !busyId && setPendingDelete(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Delete category?</DialogTitle>
            <DialogDescription>
              {pendingDelete && (
                <>
                  Delete “{pendingDelete.name}”? Categories assigned to any
                  task, including soft-deleted tasks, cannot be deleted.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(busyId)}
              onClick={() => setPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!pendingDelete || Boolean(busyId)}
              onClick={() => void remove()}
            >
              {busyId ? "Deleting…" : "Delete category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
