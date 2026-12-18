"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, Menu, X } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/controls";

export type WorkspaceUser = { id: string; name: string; role: string };
let cachedWorkspaceUser: WorkspaceUser | null = null;

export function clearWorkspaceUserCache() {
  cachedWorkspaceUser = null;
}

export type WorkspaceSection =
  | "tasks"
  | "employees"
  | "categories"
  | "events"
  | "none";

export function WorkspaceShell({
  children,
  user,
  section,
  breadcrumb,
  onTasksNavigate,
  onLogout,
  logoutBusy = false,
}: {
  children: ReactNode;
  user?: WorkspaceUser | null;
  section: WorkspaceSection;
  breadcrumb: string;
  onTasksNavigate?: () => void;
  onLogout?: () => void;
  logoutBusy?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [fetchedUser, setFetchedUser] = useState<WorkspaceUser | null>(
    () => cachedWorkspaceUser,
  );
  const [internalLogoutBusy, setInternalLogoutBusy] = useState(false);
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const firstNavRef = useRef<HTMLButtonElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const previousMenuRef = useRef(false);
  const internalLogoutRef = useRef(false);
  const currentUser = user ?? fetchedUser ?? cachedWorkspaceUser;
  const isLogoutBusy = onLogout ? logoutBusy : internalLogoutBusy;
  const breadcrumbHref: Record<string, string> = {
    Tasks: "/tasks",
    Categories: "/categories",
    Employees: "/employees",
    Events: "/events",
  };
  const parentHref = breadcrumbHref[breadcrumb] ?? "/tasks";
  const routeSegments = pathname.split("/").filter(Boolean);
  const parentSegments = parentHref.split("/").filter(Boolean);
  const currentSegments = routeSegments.slice(parentSegments.length);
  const currentBreadcrumb =
    currentSegments.length === 0
      ? null
      : currentSegments.at(-1) === "new"
        ? "New"
        : currentSegments.at(-1) === "edit"
          ? "Edit"
          : "Detail";

  useEffect(() => {
    if (user !== undefined) {
      if (user) cachedWorkspaceUser = user;
      return;
    }
    let active = true;
    fetch("/api/auth/me")
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load your account.");
        return (await response.json()) as WorkspaceUser;
      })
      .then((profile) => {
        if (active) {
          cachedWorkspaceUser = profile;
          setFetchedUser(profile);
        }
      })
      .catch(() => {
        if (active) {
          clearWorkspaceUserCache();
          setFetchedUser(null);
          router.replace("/login");
        }
      });
    return () => {
      active = false;
    };
  }, [router, user]);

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

  async function defaultLogout() {
    if (internalLogoutRef.current) return;
    internalLogoutRef.current = true;
    setInternalLogoutBusy(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to sign out.");
      clearWorkspaceUserCache();
      toast.success("Signed out.", { id: "workspace-signed-out" });
      router.replace("/login");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to sign out.",
        {
          id: "workspace-logout-error",
        },
      );
    } finally {
      internalLogoutRef.current = false;
      setInternalLogoutBusy(false);
    }
  }

  const navigate = (
    callback: (() => void) | undefined,
    fallback: () => void,
  ) => {
    setMenu(false);
    (callback ?? fallback)();
  };
  const navClass = (active: boolean) =>
    `flex min-h-10 items-center gap-3 rounded-lg px-3 text-left font-semibold transition-colors ${active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"}`;
  const initials =
    currentUser?.name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "W";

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
        <nav aria-label="Workspace" className="mt-10 grid gap-1">
          <button
            ref={firstNavRef}
            type="button"
            className={navClass(section === "tasks")}
            aria-current={section === "tasks" ? "page" : undefined}
            onClick={() =>
              navigate(onTasksNavigate, () => router.push("/tasks"))
            }
          >
            <span aria-hidden="true" className="text-base">
              ▤
            </span>
            Tasks
          </button>
          <button
            type="button"
            className={navClass(section === "categories")}
            aria-current={section === "categories" ? "page" : undefined}
            onClick={() =>
              navigate(undefined, () => router.push("/categories"))
            }
          >
            <span aria-hidden="true" className="text-base">
              ▦
            </span>
            Categories
          </button>
          <button
            type="button"
            className={navClass(section === "employees")}
            aria-current={section === "employees" ? "page" : undefined}
            onClick={() => navigate(undefined, () => router.push("/employees"))}
          >
            <span aria-hidden="true" className="text-base">
              ♙
            </span>
            Employees
          </button>
          {currentUser?.role === "ADMIN" && (
            <button
              type="button"
              className={navClass(section === "events")}
              aria-current={section === "events" ? "page" : undefined}
              onClick={() => navigate(undefined, () => router.push("/events"))}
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
            {initials}
          </span>
          <span className="block min-w-0 truncate text-label font-semibold">
            {currentUser?.name ?? "Workboard"}
          </span>
          <Button
            className="ml-auto"
            variant="ghost"
            size="sm"
            disabled={isLogoutBusy}
            onClick={() => setLogoutConfirmationOpen(true)}
          >
            {isLogoutBusy ? "Signing out…" : "Log out"}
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
        </div>
        <div className="flex h-11 items-center border-b border-border px-5 text-label text-muted-foreground md:h-16 md:px-10">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-2.5">
              <li>
                {currentBreadcrumb ? (
                  <Link
                    href={parentHref}
                    onClick={(event) => {
                      if (parentHref === "/tasks" && onTasksNavigate) {
                        event.preventDefault();
                        onTasksNavigate();
                      }
                    }}
                    className="rounded-sm hover:text-foreground hover:underline hover:underline-offset-4 focus-visible:text-foreground focus-visible:underline focus-visible:underline-offset-4"
                  >
                    {breadcrumb}
                  </Link>
                ) : (
                  <span aria-current="page">{breadcrumb}</span>
                )}
              </li>
              {currentBreadcrumb && (
                <>
                  <li aria-hidden="true">
                    <ChevronRight className="size-3.5 text-muted-foreground/70" />
                  </li>
                  <li aria-current="page">{currentBreadcrumb}</li>
                </>
              )}
            </ol>
          </nav>
        </div>
        {children}
      </main>
      <Dialog
        open={logoutConfirmationOpen}
        onOpenChange={(open) => {
          if (!isLogoutBusy) setLogoutConfirmationOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Log out?</DialogTitle>
            <DialogDescription>
              You will need to sign in again to access Workboard.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isLogoutBusy}
              onClick={() => setLogoutConfirmationOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isLogoutBusy}
              aria-busy={isLogoutBusy}
              onClick={() => void (onLogout ? onLogout() : defaultLogout())}
            >
              {isLogoutBusy ? "Signing out…" : "Log out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
