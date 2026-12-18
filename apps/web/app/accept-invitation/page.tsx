import type { Metadata } from "next";
import AcceptInvitationForm from "./accept-invitation-form";

export const metadata: Metadata = {
  title: "Accept invitation | Workboard",
  robots: { index: false, follow: false },
};

export default function AcceptInvitationPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-12 text-foreground">
      <AcceptInvitationForm />
    </main>
  );
}
