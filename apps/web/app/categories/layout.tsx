import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";

export default function CategoriesLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <WorkspaceShell section="categories" breadcrumb="Categories">
      <div className="mx-auto max-w-[1500px] px-5 py-7 md:px-10 md:py-10">
        {children}
      </div>
    </WorkspaceShell>
  );
}
