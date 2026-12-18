import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold leading-5",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border bg-card text-foreground",
        employee:
          "border-transparent bg-status-progress-bg text-status-progress",
        admin: "border-transparent bg-role-admin-bg text-role-admin",
        todo: "border-transparent bg-status-todo-bg text-status-todo",
        progress:
          "border-transparent bg-status-progress-bg text-status-progress",
        review: "border-transparent bg-status-review-bg text-status-review",
        done: "border-transparent bg-status-done-bg text-status-done",
        cancelled:
          "border-transparent bg-status-cancelled-bg text-status-cancelled",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}
