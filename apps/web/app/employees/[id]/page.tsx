"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/controls";

type Employee = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
};
type Invitation = {
  id: string;
  name: string;
  email: string;
  status: "pending" | "expired" | "revoked" | "accepted";
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
};
export default function EmployeeDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  useEffect(() => {
    fetch(`/api/employees/${encodeURIComponent(id)}`)
      .then(async (r) => {
        if (r.status === 401) {
          router.replace("/login");
          return;
        }
        if (r.ok) {
          setEmployee(await r.json());
          return;
        }
        if (r.status === 404) {
          const inviteResponse = await fetch(
            `/api/invitations/${encodeURIComponent(id)}`,
          );
          const inviteBody = await inviteResponse.json();
          if (inviteResponse.ok) {
            setInvitation(inviteBody);
            return;
          }
          throw new Error(inviteBody.message ?? "Could not load employee.");
        }
        const body = await r.json();
        throw new Error(body.message ?? "Could not load employee.");
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id, router]);

  async function invitationAction(action: "resend" | "revoke") {
    if (!invitation) return;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/invitations/${invitation.id}/${action}`,
        {
          method: "POST",
        },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message ?? `Could not ${action} invitation.`);
      toast.success(
        action === "resend"
          ? "Invitation email sent again."
          : "Invitation revoked.",
      );
      setConfirmRevoke(false);
      const updated = await fetch(`/api/invitations/${invitation.id}`);
      if (!updated.ok) throw new Error("Could not refresh invitation details.");
      setInvitation(await updated.json());
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : `Could not ${action} invitation.`;
      toast.error(message);
      setError(message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="max-w-[1500px]">
      <BackLink onClick={() => router.push("/employees")}>
        Back to employees
      </BackLink>
      <div className="mb-5 border-b border-border pb-4">
        <h1 className="text-page-title font-semibold">
          {invitation ? "Invitation details" : "Employee details"}
        </h1>
      </div>
      {loading ? (
        <div
          role="status"
          className="mx-auto w-full max-w-2xl rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground"
        >
          Loading employee…
        </div>
      ) : error ? (
        <p
          role="alert"
          className="mx-auto w-full max-w-2xl rounded-xl border border-destructive/30 bg-card p-4 text-sm text-destructive"
        >
          {error}
        </p>
      ) : invitation ? (
        <>
          <div className="mx-auto w-full max-w-2xl rounded-xl border border-border bg-card p-6">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Invitee</dt>
                <dd className="font-semibold">{invitation.name}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Email</dt>
                <dd>{invitation.email}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">
                  Invitation status
                </dt>
                <dd>
                  <Badge
                    variant={
                      invitation.status === "pending"
                        ? "review"
                        : invitation.status === "expired"
                          ? "cancelled"
                          : invitation.status === "accepted"
                            ? "done"
                            : invitation.status === "revoked"
                              ? "cancelled"
                              : "todo"
                    }
                    className="capitalize"
                  >
                    {invitation.status}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Sent</dt>
                <dd>{new Date(invitation.createdAt).toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Expires</dt>
                <dd>{new Date(invitation.expiresAt).toLocaleString()}</dd>
              </div>
              {invitation.acceptedAt && (
                <div>
                  <dt className="text-sm text-muted-foreground">Accepted</dt>
                  <dd>{new Date(invitation.acceptedAt).toLocaleString()}</dd>
                </div>
              )}
            </dl>
            {(invitation.status === "pending" ||
              invitation.status === "expired") && (
              <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                <Button
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={busy}
                  onClick={() => setConfirmRevoke(true)}
                >
                  Revoke invitation
                </Button>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => void invitationAction("resend")}
                >
                  Resend invitation
                </Button>
              </div>
            )}
          </div>
          <Dialog open={confirmRevoke} onOpenChange={setConfirmRevoke}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Revoke invitation?</DialogTitle>
                <DialogDescription>
                  The invitation sent to {invitation.email} will no longer work.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirmRevoke(false)}
                >
                  Keep invitation
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => void invitationAction("revoke")}
                >
                  Revoke invitation
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        employee && (
          <dl className="mx-auto grid w-full max-w-2xl gap-4 rounded-xl border border-border bg-card p-6 sm:grid-cols-2">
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
                <Badge
                  variant={employee.role === "ADMIN" ? "admin" : "employee"}
                >
                  {employee.role === "ADMIN" ? "Administrator" : "Employee"}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Status</dt>
              <dd>
                <Badge
                  variant={
                    employee.status === "ACTIVE"
                      ? "done"
                      : employee.status === "INVITED"
                        ? "review"
                        : "cancelled"
                  }
                >
                  {employee.status === "ACTIVE" ? "Active" : employee.status}
                </Badge>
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
