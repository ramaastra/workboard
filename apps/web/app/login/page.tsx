"use client";
import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input } from "@/components/ui/controls";
export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.status === 401) {
        const message = "Email or password is incorrect.";
        setError(message);
        toast.error(message, { id: "login-invalid", duration: 6500 });
        return;
      }
      if (!res.ok) {
        const message =
          "Workboard could not sign you in. Please try again shortly.";
        setError(message);
        toast.error(message, { id: "login-error", duration: 6500 });
        return;
      }
      const user: { id: string } = await res.json();
      toast.success("Signed in.", {
        id: `user-${user.id}-signed-in`,
        duration: 3500,
      });
      router.replace("/tasks");
    } catch {
      const message =
        "Workboard could not be reached. Check your connection and try again.";
      setError(message);
      toast.error(message, { id: "login-network-error", duration: 6500 });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6">
      <form
        onSubmit={submit}
        className="grid w-full max-w-sm gap-4 rounded-xl border bg-card p-7"
      >
        <h1 className="text-2xl font-bold">Sign in to Workboard</h1>
        <label>
          Email
          <Input name="email" type="email" required autoComplete="username" />
        </label>
        <label>
          Password
          <Input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button variant="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </main>
  );
}
