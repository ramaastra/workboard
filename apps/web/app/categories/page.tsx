"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/controls";

type Category = { id: string; name: string; createdAt: string };
type User = { role: "ADMIN" | "EMPLOYEE" };

export default function CategoriesPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [admin, setAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const [userResponse, categoryResponse] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/categories"),
      ]);
      if (userResponse.status === 401 || categoryResponse.status === 401) {
        router.replace("/login");
        return;
      }
      if (!userResponse.ok || !categoryResponse.ok)
        throw new Error("Unable to load categories.");
      const user: User = await userResponse.json();
      setAdmin(user.role === "ADMIN");
      setCategories(await categoryResponse.json());
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load categories.",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function remove(category: Category) {
    if (
      !window.confirm(
        `Delete “${category.name}”? Categories assigned to any task cannot be deleted.`,
      )
    )
      return;
    setBusyId(category.id);
    setError("");
    try {
      const response = await fetch(`/api/categories/${category.id}`, {
        method: "DELETE",
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? "Unable to delete category.");
      setCategories((current) =>
        current.filter((item) => item.id !== category.id),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to delete category.",
      );
    } finally {
      setBusyId("");
    }
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Task settings</p>
          <h1 className="text-3xl font-bold">Categories</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Categories organize tasks and are available in task filters.
          </p>
        </div>
        {admin && (
          <Button asChild variant="primary">
            <Link href="/categories/new">New category</Link>
          </Button>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-destructive/30 bg-card p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading categories…</p>
      ) : categories.length === 0 ? (
        <p className="rounded-lg border border-border bg-card p-6 text-muted-foreground">
          No categories yet.
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
            {categories.map((category) => (
              <li
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <span className="font-semibold">{category.name}</span>
                {admin && (
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/categories/${category.id}/edit`}>Edit</Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busyId === category.id}
                      onClick={() => void remove(category)}
                    >
                      {busyId === category.id ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
