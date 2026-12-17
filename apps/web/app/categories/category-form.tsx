"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";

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
      router.push("/categories");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to save category.",
      );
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
      <div>
        <h1 className="text-2xl font-bold">Administrator access required</h1>
        <p className="mt-2 text-muted-foreground">
          Only administrators can manage categories.
        </p>
        <Link
          className="mt-4 inline-block text-primary underline"
          href="/categories"
        >
          Return to categories
        </Link>
      </div>
    );

  return (
    <section className="max-w-xl">
      <Link className="text-sm text-primary underline" href="/categories">
        ← Categories
      </Link>
      <h1 className="mb-6 mt-3 text-3xl font-bold">
        {categoryId ? "Edit category" : "New category"}
      </h1>
      <form
        onSubmit={submit}
        className="grid gap-4 rounded-lg border border-border bg-card p-6"
      >
        <label
          className="grid gap-1 text-sm font-semibold"
          htmlFor="category-name"
        >
          Category name
          <Input
            id="category-name"
            required
            maxLength={100}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="For example, Research"
          />
          <span className="text-xs font-normal text-muted-foreground">
            Names are trimmed and must be unique regardless of capitalization.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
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
