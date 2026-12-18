"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/controls";
import { BackLink } from "@/components/ui/back-link";
import { FormField } from "@/components/ui/form-field";
import { toast } from "sonner";

export default function NewEmployeePage() {
  const router = useRouter();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    setBusy(true);
    try {
      const response = await fetch("/api/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? "Could not send employee invitation.");
      toast.success("Invitation email sent.", {
        id: `employee-${body.id}-created`,
      });
      router.push("/employees");
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not send employee invitation.";
      setError(message);
      toast.error(message, { id: "employee-create-error" });
    } finally {
      setBusy(false);
    }
  }
  if (admin === null)
    return (
      <p
        role="status"
        className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground"
      >
        Checking administrator access…
      </p>
    );
  if (!admin)
    return (
      <section className="max-w-[1500px]">
        <BackLink onClick={() => router.push("/employees")}>
          Back to employees
        </BackLink>
        <div className="mb-5 border-b border-border pb-4">
          <h1 className="text-page-title font-semibold">
            Administrator access required
          </h1>
        </div>
        <p className="mt-2 text-muted-foreground">
          Only administrators can invite employees.
        </p>
      </section>
    );
  return (
    <section className="max-w-[1500px]">
      <BackLink onClick={() => router.push("/employees")}>
        Back to employees
      </BackLink>
      <div className="mb-5 border-b border-border pb-4">
        <h1 className="text-page-title font-semibold">Invite employee</h1>
      </div>
      <form
        onSubmit={submit}
        className="mx-auto grid w-full max-w-2xl gap-4 rounded-xl border border-border bg-card p-6"
      >
        <FormField id="employee-name" label="Full name" required>
          <Input
            id="employee-name"
            required
            maxLength={150}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField id="employee-email" label="Email" required>
          <Input
            id="employee-email"
            required
            type="email"
            maxLength={320}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
            onClick={() => router.push("/employees")}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? "Sending invitation…" : "Send invitation"}
          </Button>
        </div>
      </form>
    </section>
  );
}
