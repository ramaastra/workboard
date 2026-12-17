import Link from "next/link";
import type { ReactNode } from "react";

export default function EmployeesLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Link href="/employees" className="font-bold">
            Workboard · Employees
          </Link>
          <nav
            aria-label="Main navigation"
            className="flex gap-4 text-sm font-semibold"
          >
            <Link
              href="/tasks"
              className="text-muted-foreground hover:text-foreground"
            >
              Tasks
            </Link>
            <Link href="/employees">Employees</Link>
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-8">{children}</div>
    </main>
  );
}
