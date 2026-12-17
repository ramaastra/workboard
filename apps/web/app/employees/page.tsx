"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";

type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
};
type User = { role: "ADMIN" | "EMPLOYEE" };

export default function EmployeesPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (r.status === 401) {
          router.replace("/login");
          return;
        }
        if (!r.ok) throw new Error("Could not load your account.");
        setUser(await r.json());
      })
      .catch((e: Error) => setError(e.message));
  }, [router]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch(
      `/api/employees?page=${page}&pageSize=20${search ? `&search=${encodeURIComponent(search)}` : ""}`,
    )
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.message ?? "Could not load employees.");
        return body;
      })
      .then((body) => {
        if (alive) {
          setEmployees(body.data);
          setTotalPages(body.meta.totalPages || 1);
          setError("");
        }
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [page, search]);

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Directory</p>
          <h1 className="text-3xl font-bold">Employees</h1>
        </div>
        {user?.role === "ADMIN" && (
          <Button asChild>
            <Link href="/employees/new">Register employee</Link>
          </Button>
        )}
      </div>
      <label className="mb-4 block max-w-md text-sm font-semibold">
        Search employees
        <Input
          className="mt-1"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Name or email"
        />
      </label>
      {loading ? (
        <p role="status">Loading employees…</p>
      ) : error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : employees.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-muted-foreground">
          No employees found.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-3">Name</th>
                <th className="p-3">Email</th>
                <th className="p-3">Role</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => (
                <tr key={employee.id} className="border-t border-border">
                  <td className="p-3">
                    <Link
                      className="font-semibold text-primary hover:underline"
                      href={`/employees/${employee.id}`}
                    >
                      {employee.name}
                    </Link>
                  </td>
                  <td className="p-3">{employee.email}</td>
                  <td className="p-3">
                    {employee.role === "ADMIN" ? "Admin" : "Employee"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex items-center justify-end gap-3">
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="text-sm">
          Page {page} of {totalPages}
        </span>
        <Button
          variant="outline"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </section>
  );
}
