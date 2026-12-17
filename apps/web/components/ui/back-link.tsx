"use client";

import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "./controls";

export function BackLink({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="link"
      className="mb-7 gap-2 text-primary-hover"
      onClick={onClick}
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {children}
    </Button>
  );
}
