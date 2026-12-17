import { cn } from "@/lib/utils";

export function FormField({
  id,
  label,
  required = false,
  description,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  description?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const hintId = description || error ? `${id}-hint` : undefined;
  return (
    <div className={cn("grid content-start min-w-0 gap-1.5", className)}>
      <label htmlFor={id} className="text-label font-semibold text-foreground">
        {label}
        {required && (
          <span className="ml-1 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {(description || error) && (
        <p
          id={hintId}
          role={error ? "alert" : undefined}
          className={cn(
            error
              ? "text-sm text-destructive"
              : "text-xs text-muted-foreground",
          )}
        >
          {error || description}
        </p>
      )}
    </div>
  );
}
