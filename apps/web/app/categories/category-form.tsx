"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";
import { BackLink } from "@/components/ui/back-link";
import { FormField } from "@/components/ui/form-field";
import { toast } from "sonner";

type Category = { id: string; name: string };

export function CategoryForm({ categoryId }: { categoryId?: string }) {
  const router = useRouter();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(!!categoryId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/auth/me");
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok)
          throw new Error("Unable to verify administrator access.");
        const user = await response.json();
        if (!active) return;
        setAdmin(user.role === "ADMIN");
        if (categoryId) {
          const categoriesResponse = await fetch("/api/categories");
          if (!categoriesResponse.ok)
            throw new Error("Unable to load category.");
          const categories: Category[] = await categoriesResponse.json();
          const category = categories.find((item) => item.id === categoryId);
          if (!category) throw new Error("Category not found.");
          if (active) setName(category.name);
        }
      } catch (cause) {
        if (active)
          setError(
            cause instanceof Error ? cause.message : "Unable to load category.",
          );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [categoryId, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedName = name.trim();
    if (!normalizedName || [...normalizedName].length > 100) {
      setError("Enter a category name from 1 to 100 characters.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        categoryId ? `/api/categories/${categoryId}` : "/api/categories",
        {
          method: categoryId ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: normalizedName }),
        },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? "Unable to save category.");
      toast.success(categoryId ? "Category updated." : "Category created.", {
        id: `category-${body.id}-${categoryId ? "updated" : "created"}`,
      });
      router.push("/categories");
      router.refresh();
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Unable to save category.";
      setError(message);
      toast.error(message, { id: "category-save-error" });
    } finally {
      setSaving(false);
    }
  }

  if (loading || (admin === null && !error))
    return (
      <p role="status">
        {loading ? "Loading category…" : "Checking administrator access…"}
      </p>
    );
  if (admin === null)
    return (
      <p role="alert" className="text-destructive">
        {error}
      </p>
    );
  if (!admin)
    return (
      <section className="max-w-[1500px]">
        <BackLink onClick={() => router.push("/categories")}>
          Back to categories
        </BackLink>
        <div className="mb-5 border-b border-border pb-4">
          <h1 className="text-page-title font-semibold">
            Administrator access required
          </h1>
        </div>
        <p className="mt-2 text-muted-foreground">
          Only administrators can manage categories.
        </p>
      </section>
    );

  return (
    <section className="max-w-[1500px]">
      <BackLink onClick={() => router.push("/categories")}>
        Back to categories
      </BackLink>
      <div className="mb-5 border-b border-border pb-4">
        <h1 className="text-page-title font-semibold">
          {categoryId ? "Edit category" : "New category"}
        </h1>
      </div>
      <form
        onSubmit={submit}
        className="mx-auto grid w-full max-w-2xl gap-4 rounded-xl border border-border bg-card p-6"
      >
        <FormField id="category-name" label="Category name" required>
          <Input
            id="category-name"
            required
            maxLength={100}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="For example, Research"
          />
        </FormField>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/categories")}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving
              ? "Saving…"
              : categoryId
                ? "Save changes"
                : "Create category"}
          </Button>
        </div>
      </form>
    </section>
  );
}
