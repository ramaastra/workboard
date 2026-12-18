import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createTransport } from "nodemailer";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

@Injectable()
export class InvitationMailer {
  async sendInvitation(email: string, name: string, token: string) {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT ?? 1025);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535)
      throw new ServiceUnavailableException("Invitation email is unavailable");

    const secure = process.env.SMTP_SECURE === "true";
    const transporter = createTransport({
      host,
      port,
      secure,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      ...(process.env.SMTP_USER
        ? {
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS ?? "",
            },
          }
        : {}),
    });
    const configuredUrl = process.env.APP_URL;
    if (process.env.NODE_ENV === "production" && !configuredUrl)
      throw new ServiceUnavailableException("Invitation email is unavailable");
    const appUrl = configuredUrl ?? "http://localhost:3000";
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(appUrl);
    } catch {
      throw new ServiceUnavailableException("Invitation email is unavailable");
    }
    if (
      !["http:", "https:"].includes(parsedUrl.protocol) ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.pathname !== "/" ||
      parsedUrl.search ||
      parsedUrl.hash
    )
      throw new ServiceUnavailableException("Invitation email is unavailable");
    const link = `${parsedUrl.origin}/accept-invitation#token=${encodeURIComponent(token)}`;
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM ?? "Workboard <no-reply@workboard.local>",
        to: email,
        subject: "You are invited to Workboard",
        text: `Hello ${name},\n\nYou have been invited to Workboard. Accept your invitation and choose a password within 24 hours:\n${link}\n\nIf you were not expecting this email, you can ignore it.`,
        html: `<p>Hello ${escapeHtml(name)},</p><p>You have been invited to Workboard. Accept your invitation and choose a password within 24 hours:</p><p><a href="${escapeHtml(link)}">Accept invitation</a></p><p>If you were not expecting this email, you can ignore it.</p>`,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
    } catch {
      throw new ServiceUnavailableException(
        "Invitation email could not be sent",
      );
    } finally {
      transporter.close();
    }
  }
}
