import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function EmployeesLayout({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell section="employees" breadcrumb="Employees">
      <div className="mx-auto max-w-[1500px] px-5 py-7 md:px-10 md:py-10">
        {children}
      </div>
    </WorkspaceShell>
  );
}
