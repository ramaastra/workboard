"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
};
export default function EmployeeDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    fetch(`/api/employees/${encodeURIComponent(id)}`)
      .then(async (r) => {
        const body = await r.json();
        if (r.status === 401) {
          router.replace("/login");
          return;
        }
        if (!r.ok) throw new Error(body.message ?? "Could not load employee.");
        setEmployee(body);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id, router]);
  return (
    <section className="max-w-2xl">
      <Link className="text-sm text-primary underline" href="/employees">
        ← Employee directory
      </Link>
      <h1 className="mb-6 mt-3 text-3xl font-bold">Employee details</h1>
      {loading ? (
        <p role="status">Loading employee…</p>
      ) : error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : (
        employee && (
          <dl className="grid gap-4 rounded-lg border border-border bg-card p-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Name</dt>
              <dd className="font-semibold">{employee.name}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Email</dt>
              <dd>{employee.email}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Role</dt>
              <dd>
                {employee.role === "ADMIN" ? "Administrator" : "Employee"}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Status</dt>
              <dd>
                {employee.status === "ACTIVE" ? "Active" : employee.status}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Registered</dt>
              <dd>{new Date(employee.createdAt).toLocaleDateString()}</dd>
            </div>
          </dl>
        )
      )}
    </section>
  );
}
