"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Eye, Plus, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import type { EntityListConfig, EntityListState } from "../entity-list-state";
import { useDebouncedValue } from "../use-debounced-value";
import { useEntityListState } from "../use-entity-list-state";

type Employee = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "EMPLOYEE";
  status: "ACTIVE" | "INVITED" | "EXPIRED" | "INACTIVE";
  createdAt: string;
  recordType?: "employee" | "invitation";
  expiresAt?: string | null;
};
type EmployeeResponse = {
  data: Employee[];
  meta: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
};
type User = { role: "ADMIN" | "EMPLOYEE" };
const employeeColumns = ["Name", "Email", "Role", "Created date"] as const;
const defaultEmployeeColumns = ["Name", "Email", "Role"] as const;
const employeeConfig: EntityListConfig = {
  availableColumns: employeeColumns,
  mandatoryColumn: "Name",
  filterKeys: ["role", "status"],
  sortKeys: ["name", "email", "role", "createdAt"],
  defaultSort: "name",
  defaultDirection: "asc",
};

function setListField(
  setState: React.Dispatch<React.SetStateAction<EntityListState>>,
  field: string,
  value: string,
) {
  setState((current) => ({
    ...current,
    page: 1,
    filters: { ...current.filters, [field]: value },
  }));
}

export default function EmployeesPage() {
  const router = useRouter();
  const [list, setList, listReady] = useEntityListState(
    "workboard-employees-list-v1",
    employeeConfig,
  );
  const debouncedSearch = useDebouncedValue(list.search);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [meta, setMeta] = useState<EmployeeResponse["meta"]>({
    page: 1,
    pageSize: 20,
    totalItems: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterDraft, setFilterDraft] = useState<Record<string, string>>({});
  const [invitationBusy, setInvitationBusy] = useState<string | null>(null);
  const [invitationToRevoke, setInvitationToRevoke] = useState<Employee | null>(
    null,
  );
  const [listRevision, setListRevision] = useState(0);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return null;
        }
        if (!response.ok) throw new Error("Could not load your account.");
        return (await response.json()) as User;
      })
      .then((profile) => {
        if (profile) setUser(profile);
      })
      .catch((cause: Error) => setError(cause.message));
  }, [router]);

  useEffect(() => {
    if (user?.role === "EMPLOYEE" && list.filters.status) {
      setList((current) => {
        const filters = { ...current.filters };
        delete filters.status;
        return { ...current, page: 1, filters };
      });
    }
  }, [list.filters.status, setList, user?.role]);

  async function handleInvitationAction(
    invitation: Employee,
    action: "resend" | "revoke",
  ) {
    setInvitationBusy(invitation.id);
    try {
      const response = await fetch(
        `/api/invitations/${invitation.id}/${action}`,
        { method: "POST" },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? `Could not ${action} invitation.`);
      toast.success(
        action === "resend"
          ? "Invitation email sent again."
          : "Invitation revoked.",
      );
      setInvitationToRevoke(null);
      setEmployees((current) =>
        action === "revoke"
          ? current.filter((row) => row.id !== invitation.id)
          : current.map((row) =>
              row.id === invitation.id
                ? {
                    ...row,
                    status: "INVITED",
                    expiresAt: body.expiresAt,
                  }
                : row,
            ),
      );
      if (action === "revoke") {
        setList((current) => ({ ...current, page: 1 }));
        setListRevision((revision) => revision + 1);
      }
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : `Could not ${action} invitation.`;
      toast.error(message);
      setError(message);
    } finally {
      setInvitationBusy(null);
    }
  }

  useEffect(() => {
    if (!listReady || !user) return;
    let alive = true;
    const params = new URLSearchParams({
      page: String(list.page),
      pageSize: String(list.pageSize),
      sort: list.sort,
      direction: list.direction,
    });
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (list.filters.role) params.set("role", list.filters.role);
    if (user.role === "ADMIN" && list.filters.status)
      params.set("status", list.filters.status);
    setLoading(true);
    setError("");
    fetch(
      `/api/employees/${user.role === "ADMIN" ? "management" : ""}?${params}`,
    )
      .then(async (response) => {
        const body = (await response.json()) as EmployeeResponse & {
          message?: string;
        };
        if (!response.ok)
          throw new Error(body.message ?? "Could not load employees.");
        return body;
      })
      .then((body) => {
        if (!alive) return;
        setEmployees(body.data);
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
    list.filters.role,
    list.filters.status,
    list.page,
    list.pageSize,
    listRevision,
    listReady,
    list.sort,
    user,
  ]);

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

  const activeFilterItems = [
    ...(list.filters.role
      ? [{ key: "role", label: `Role: ${list.filters.role}` }]
      : []),
    ...(list.filters.status
      ? [{ key: "status", label: `Status: ${list.filters.status}` }]
      : []),
  ];
  const hasInvitationActions =
    user?.role === "ADMIN" &&
    employees.some((employee) => employee.recordType === "invitation");
  return (
    <section>
      <div className="flex min-h-10 flex-wrap items-start justify-between gap-5">
        <h1 className="text-page-title font-semibold tracking-[-0.035em]">
          Employees
        </h1>
        {user?.role === "ADMIN" && (
          <Button asChild variant="primary" className="shrink-0">
            <Link href="/employees/new">
              <Plus className="size-4" aria-hidden="true" />
              Invite employee
            </Link>
          </Button>
        )}
      </div>
      <EntityListToolbar
        entityLabel="Employees"
        search={list.search}
        onSearchChange={(search) =>
          setList((current) => ({ ...current, search, page: 1 }))
        }
        filters={
          <>
            {list.columns.includes("Role") && (
              <FormField id="employee-role-filter" label="Role">
                <Select
                  value={filterDraft.role || "all"}
                  onValueChange={(role) =>
                    setFilterDraft((current) => ({
                      ...current,
                      role: role === "all" ? "" : role,
                    }))
                  }
                >
                  <SelectTrigger id="employee-role-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    <SelectItem value="ADMIN">Admin</SelectItem>
                    <SelectItem value="EMPLOYEE">Employee</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            )}
            {user?.role === "ADMIN" && (
              <FormField id="employee-status-filter" label="Status">
                <Select
                  value={filterDraft.status || "all"}
                  onValueChange={(status) =>
                    setFilterDraft((current) => ({
                      ...current,
                      status: status === "all" ? "" : status,
                    }))
                  }
                >
                  <SelectTrigger id="employee-status-filter">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INVITED">Invited</SelectItem>
                    <SelectItem value="EXPIRED">Invitation expired</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            )}
          </>
        }
        filterCount={activeFilterItems.length}
        onFilterOpen={() => setFilterDraft({ ...list.filters })}
        onApplyFilters={(event) => {
          event.preventDefault();
          setList((current) => ({
            ...current,
            page: 1,
            filters: Object.fromEntries(
              Object.entries(filterDraft).filter(([, value]) => value),
            ),
          }));
        }}
        onClearFilters={() => {
          setFilterDraft({});
          setList((current) => ({ ...current, page: 1, filters: {} }));
        }}
        columns={employeeColumns}
        visibleColumns={list.columns}
        defaultColumns={defaultEmployeeColumns}
        mandatoryColumn="Name"
        onApplyColumns={(columns) =>
          setList((current) => ({ ...current, columns }))
        }
      />
      <ActiveFilterChips
        items={activeFilterItems}
        onRemove={(key) => setListField(setList, key, "")}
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
          Loading employees…
        </div>
      ) : employees.length === 0 ? (
        <div className="mt-4 rounded-xl border border-border bg-card px-6 py-12 text-center">
          <h2 className="text-base font-semibold">
            {list.search || list.filters.role
              ? "No employees found"
              : "No employees yet"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {list.search || list.filters.role
              ? "Try a different search or clear your filters."
              : "Employees will appear here after they accept an invitation."}
          </p>
        </div>
      ) : (
        <section aria-label="Employee results" className="mt-4">
          <div
            tabIndex={0}
            role="region"
            aria-label="Employee results. Scroll vertically and horizontally to view all rows and columns."
            aria-busy={loading}
            className="max-h-[calc(100dvh-23rem)] overscroll-contain overflow-x-auto overflow-y-auto rounded-xl border border-border bg-card focus-visible:border-ring md:max-h-[calc(100dvh-24rem)]"
          >
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead className="bg-secondary/65 text-xs font-semibold text-muted-foreground">
                <tr className="border-b border-border">
                  <SortableHeader
                    label="Name"
                    field="name"
                    sort={list.sort}
                    direction={list.direction}
                    onSort={changeSort}
                  />
                  {list.columns.includes("Email") && (
                    <SortableHeader
                      label="Email"
                      field="email"
                      sort={list.sort}
                      direction={list.direction}
                      onSort={changeSort}
                    />
                  )}
                  {list.columns.includes("Role") && (
                    <SortableHeader
                      label="Role"
                      field="role"
                      sort={list.sort}
                      direction={list.direction}
                      onSort={changeSort}
                    />
                  )}
                  <th
                    scope="col"
                    className="sticky top-0 z-20 bg-secondary px-4 py-3 text-left"
                  >
                    Status
                  </th>
                  {list.columns.includes("Created date") && (
                    <SortableHeader
                      label="Created date"
                      field="createdAt"
                      sort={list.sort}
                      direction={list.direction}
                      onSort={changeSort}
                    />
                  )}
                  <th
                    scope="col"
                    className="relative w-px whitespace-nowrap px-4 py-3 text-right sticky right-0 top-0 z-30 bg-secondary before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-['']"
                  >
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr
                    key={`${employee.recordType ?? "employee"}-${employee.id}`}
                    className="group border-b border-border/80 transition-colors last:border-0 hover:bg-secondary/45"
                  >
                    <td className="h-[54px] max-w-64 px-4 py-2 text-sm">
                      <span className="font-semibold text-foreground">
                        {employee.name}
                      </span>
                    </td>
                    {list.columns.includes("Email") && (
                      <td className="h-[54px] max-w-64 truncate px-4 py-2 text-sm">
                        {employee.email}
                      </td>
                    )}
                    {list.columns.includes("Role") && (
                      <td className="h-[54px] px-4 py-2 text-sm">
                        <Badge
                          variant={
                            employee.role === "ADMIN" ? "admin" : "employee"
                          }
                        >
                          {employee.role === "ADMIN" ? "Admin" : "Employee"}
                        </Badge>
                      </td>
                    )}
                    <td className="h-[54px] px-4 py-2 text-sm">
                      <Badge
                        variant={
                          employee.status === "ACTIVE"
                            ? "done"
                            : employee.status === "INVITED"
                              ? "review"
                              : employee.status === "EXPIRED"
                                ? "cancelled"
                                : "cancelled"
                        }
                      >
                        {employee.status === "EXPIRED"
                          ? "Invitation expired"
                          : employee.status === "INVITED"
                            ? "Invited"
                            : employee.status === "ACTIVE"
                              ? "Active"
                              : "Inactive"}
                      </Badge>
                    </td>
                    {list.columns.includes("Created date") && (
                      <td className="h-[54px] px-4 py-2 text-sm">
                        <time dateTime={employee.createdAt}>
                          {new Date(employee.createdAt).toLocaleDateString()}
                        </time>
                      </td>
                    )}
                    <td className="relative h-[54px] w-px whitespace-nowrap px-4 py-2 text-sm sticky right-0 z-10 bg-card before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-border before:content-[''] group-hover:bg-secondary">
                      <div
                        className={
                          hasInvitationActions
                            ? "grid grid-cols-[repeat(3,2rem)] justify-end gap-1.5"
                            : "flex justify-end gap-1.5"
                        }
                      >
                        <Button
                          asChild
                          size="icon-sm"
                          variant="outline"
                          className="border-status-progress/30 bg-status-progress-bg text-status-progress hover:bg-status-progress-bg hover:text-status-progress"
                        >
                          <Link
                            href={`/employees/${employee.id}`}
                            aria-label={`View details for ${employee.name}`}
                            title="View details"
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                        {user?.role === "ADMIN" &&
                        employee.recordType === "invitation" ? (
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className="border-status-done/30 bg-status-done-bg text-status-done hover:bg-status-done-bg hover:text-status-done"
                            disabled={invitationBusy === employee.id}
                            aria-label={`Resend invitation to ${employee.email}`}
                            title="Resend invitation"
                            onClick={() =>
                              void handleInvitationAction(employee, "resend")
                            }
                          >
                            <RotateCw className="size-3.5" aria-hidden="true" />
                          </Button>
                        ) : hasInvitationActions ? (
                          <span className="size-8" aria-hidden="true" />
                        ) : null}
                        {user?.role === "ADMIN" &&
                        employee.recordType === "invitation" ? (
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className="border-status-cancelled/30 bg-status-cancelled-bg text-destructive hover:bg-status-cancelled-bg hover:text-destructive"
                            disabled={invitationBusy === employee.id}
                            aria-label={`Revoke invitation to ${employee.email}`}
                            title="Revoke invitation"
                            onClick={() => setInvitationToRevoke(employee)}
                          >
                            <Ban className="size-3.5" aria-hidden="true" />
                          </Button>
                        ) : hasInvitationActions ? (
                          <span className="size-8" aria-hidden="true" />
                        ) : null}
                      </div>
                    </td>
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
        shown={employees.length}
        itemLabel={user?.role === "ADMIN" ? "directory entries" : "employees"}
        loading={loading}
        onPage={(page) => setList((current) => ({ ...current, page }))}
        onPageSize={(pageSize) =>
          setList((current) => ({ ...current, page: 1, pageSize }))
        }
      />
      <Dialog
        open={!!invitationToRevoke}
        onOpenChange={(open) => !open && setInvitationToRevoke(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke invitation?</DialogTitle>
            <DialogDescription>
              The invitation sent to {invitationToRevoke?.email} will no longer
              work.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={!!invitationBusy}
              onClick={() => setInvitationToRevoke(null)}
            >
              Keep invitation
            </Button>
            <Button
              variant="destructive"
              disabled={!!invitationBusy}
              onClick={() =>
                invitationToRevoke &&
                void handleInvitationAction(invitationToRevoke, "revoke")
              }
            >
              Revoke invitation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
