import type { Logger } from "../../platform/logging/logger.js";

// Lightweight email template payload. Concrete templates live next to
// this service (React Email when wired up); for now we pass raw bodies
// so the dev console transport works without extra deps.
export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  // Identifier used for SIEM correlation and bounce/complaint tracking.
  category: "verify_email" | "password_reset" | "new_device_login" | "session_revoked" | "mfa_enrolled";
}

export interface EmailTransport {
  send(msg: EmailMessage): Promise<void>;
}

// Dev transport: writes the email to the structured logger. Loud enough
// that engineers see verification links during local dev; never sends
// over the wire so test inboxes can't be accidentally polluted.
export class ConsoleEmailTransport implements EmailTransport {
  constructor(private readonly logger: Logger) {}
  async send(msg: EmailMessage): Promise<void> {
    this.logger.info("[email/console] would send", {
      to: msg.to,
      subject: msg.subject,
      category: msg.category,
      preview: msg.text.slice(0, 280),
    });
  }
}

// Production transport stub — wire to Resend in deploy. Kept here so the
// boundary is clear: a single .send() call is the only place an email
// can leave the system; rate limiting and audit happen at the caller.
export class ResendEmailTransport implements EmailTransport {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly logger: Logger,
  ) {}
  async send(msg: EmailMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        from: this.from,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        tags: [{ name: "category", value: msg.category }],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      this.logger.error("email.resend.failed", { status: res.status, body, category: msg.category });
      throw new Error(`Resend send failed: ${res.status}`);
    }
  }
}

// Builders kept stupid-simple HTML; swap for React Email components when
// available. The plain-text alternative is mandatory for deliverability.
export const EmailTemplates = {
  verifyEmail(input: { name: string; link: string }): { subject: string; html: string; text: string } {
    const sub = "Verify your email";
    return {
      subject: sub,
      html: `<p>Hi ${esc(input.name)},</p><p>Click below to verify your email:</p><p><a href="${esc(input.link)}">${esc(input.link)}</a></p><p>This link expires in 1 hour.</p>`,
      text: `Hi ${input.name},\nVerify your email: ${input.link}\nThis link expires in 1 hour.`,
    };
  },
  passwordReset(input: { name: string; link: string; ip: string; ua: string }) {
    return {
      subject: "Reset your password",
      html: `<p>Hi ${esc(input.name)},</p><p>A password reset was requested from ${esc(input.ip)} (${esc(input.ua)}). If this was you, click below; otherwise ignore this email.</p><p><a href="${esc(input.link)}">${esc(input.link)}</a></p><p>This link expires in 30 minutes.</p>`,
      text: `Hi ${input.name},\nA password reset was requested from ${input.ip} (${input.ua}).\nIf this was you: ${input.link}\nThis link expires in 30 minutes.`,
    };
  },
  newDeviceLogin(input: { name: string; ip: string; ua: string; geo: string }) {
    return {
      subject: "New sign-in to your account",
      html: `<p>Hi ${esc(input.name)},</p><p>A new sign-in was detected:</p><ul><li>IP: ${esc(input.ip)}</li><li>Device: ${esc(input.ua)}</li><li>Location: ${esc(input.geo)}</li></ul><p>If this wasn't you, change your password immediately and revoke the session in account settings.</p>`,
      text: `Hi ${input.name},\nA new sign-in: ${input.ip} / ${input.ua} / ${input.geo}\nIf this wasn't you, change your password and revoke the session.`,
    };
  },
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
