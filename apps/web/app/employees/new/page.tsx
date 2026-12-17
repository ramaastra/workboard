"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";

export default function NewEmployeePage() {
  const router = useRouter();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ id: string; name: string } | null>(
    null,
  );
  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (r.status === 401) {
          router.replace("/login");
          return;
        }
        if (!r.ok) throw new Error("Could not verify your account.");
        setAdmin((await r.json()).role === "ADMIN");
      })
      .catch((e: Error) => setError(e.message));
  }, [router]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (name.trim().length < 1 || name.trim().length > 150) {
      setError("Name must be 1 to 150 characters.");
      return;
    }
    if ([...password].length < 15) {
      setError("Password must be at least 15 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/employees", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? "Could not register employee.");
      setCreated({ id: body.id, name: body.name });
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not register employee.");
    } finally {
      setBusy(false);
    }
  }
  if (admin === null)
    return <p role="status">Checking administrator access…</p>;
  if (!admin)
    return (
      <div>
        <h1 className="text-2xl font-bold">Administrator access required</h1>
        <p className="mt-2 text-muted-foreground">
          Only administrators can register employees.
        </p>
        <Link
          className="mt-4 inline-block text-primary underline"
          href="/employees"
        >
          Return to employees
        </Link>
      </div>
    );
  if (created)
    return (
      <div className="max-w-xl rounded-lg border border-border bg-card p-6">
        <p role="status" className="font-semibold">
          {created.name} was registered successfully.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          The account is active and can sign in with its assigned password.
        </p>
        <div className="mt-5 flex gap-3">
          <Button onClick={() => router.push(`/employees/${created.id}`)}>
            View employee
          </Button>
          <Button variant="outline" onClick={() => router.push("/employees")}>
            Employee directory
          </Button>
        </div>
      </div>
    );
  return (
    <section className="max-w-xl">
      <Link className="text-sm text-primary underline" href="/employees">
        ← Employee directory
      </Link>
      <h1 className="mb-6 mt-3 text-3xl font-bold">Register employee</h1>
      <form
        onSubmit={submit}
        className="grid gap-4 rounded-lg border border-border bg-card p-6"
      >
        <label className="grid gap-1 text-sm font-semibold">
          Full name
          <Input
            required
            maxLength={150}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Email
          <Input
            required
            type="email"
            maxLength={320}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Initial password
          <Input
            required
            type="password"
            minLength={15}
            maxLength={256}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="text-xs font-normal text-muted-foreground">
            At least 15 characters. Share it with the employee through your
            established secure channel.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Registering…" : "Register employee"}
        </Button>
      </form>
    </section>
  );
}
