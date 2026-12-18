"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@/components/ui/controls";
import { FormField } from "@/components/ui/form-field";

type Invite = { name: string; email: string };

export default function AcceptInvitationForm() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
    if (!value) {
      setError("This invitation link is invalid or expired.");
      return;
    }
    setToken(value);
    fetch("/api/invitations/validate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: value }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(
            body.message ?? "This invitation link is invalid or expired.",
          );
        setInvite(body);
      })
      .catch((cause: Error) => setError(cause.message));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    if ([...password].length < 15) {
      setError("Password must be at least 15 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? "Could not accept invitation.");
      setToken("");
      setPassword("");
      setConfirmation("");
      toast.success("Your account is ready. You can sign in now.");
      router.replace("/login");
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Could not accept invitation.";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-sm">
      <h1 className="text-page-title font-semibold">Accept your invitation</h1>
      {invite ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Create a password for {invite.name} ({invite.email}).
          </p>
          <form className="mt-6 grid gap-4" onSubmit={submit}>
            <FormField id="invite-password" label="Password" required>
              <Input
                id="invite-password"
                required
                type="password"
                minLength={15}
                maxLength={256}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </FormField>
            <FormField
              id="invite-password-confirm"
              label="Confirm password"
              required
            >
              <Input
                id="invite-password-confirm"
                required
                type="password"
                minLength={15}
                maxLength={256}
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </FormField>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Creating account…" : "Accept invitation"}
            </Button>
          </form>
        </>
      ) : (
        <p
          role={error ? "alert" : "status"}
          className="mt-3 text-sm text-muted-foreground"
        >
          {error || "Checking your invitation…"}
        </p>
      )}
    </section>
  );
}
