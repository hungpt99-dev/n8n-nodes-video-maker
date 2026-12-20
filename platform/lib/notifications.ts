import { Resend } from "resend";
import type { AdminClient } from "./supabase/admin";
import type { Project, Profile, Task } from "./types";
import { appUrl } from "./env";
import { logger } from "./logger";

interface Recipient {
  email?: string;
  telegramChatId?: string;
  emailOptOut?: boolean;
  telegramOptOut?: boolean;
  name?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function getRecipients(
  admin: AdminClient,
  projectId: string,
  preference: "onReview" | "onPublish"
): Promise<Recipient[]> {
  const { data: members } = await admin
    .from("project_members")
    .select("user_id,role")
    .eq("project_id", projectId)
    .in("role", ["owner", "editor", "reviewer"]);

  if (!members || members.length === 0) return [];

  const userIds = [...new Set(members.map((member) => member.user_id))];
  const { data: profiles } = await admin
    .from("profiles")
    .select("id,email,full_name,notifications")
    .in("id", userIds);

  return (profiles ?? [])
    .map((profile) => {
      const notifications = (profile.notifications ?? {}) as Profile["notifications"];
      return {
        email:
          notifications.emailAddress ?? profile.email ?? undefined,
        telegramChatId: notifications.telegramChatId,
        emailOptOut: notifications[preference] === false,
        telegramOptOut: notifications.telegram === false,
        name: profile.full_name ?? undefined,
      };
    })
    .filter(
      (recipient) =>
        !recipient.emailOptOut && !recipient.telegramOptOut && Boolean(recipient.email || recipient.telegramChatId)
    );
}

async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from:
        process.env.NOTIFICATION_EMAIL_FROM ??
        "Video Maker Platform <no-reply@example.com>",
      to,
      subject,
      html,
    });
    if (error) {
      logger.error("Resend notification failed", { to, message: error.message });
      return false;
    }
    return true;
  } catch (error) {
    logger.error("Resend notification threw", {
      to,
      message: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

async function sendTelegram(
  chatId: string,
  text: string
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) return false;

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!response.ok) {
      logger.error("Telegram notification failed", { status: response.status });
      return false;
    }
    return true;
  } catch (error) {
    logger.error("Telegram notification threw", {
      message: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export async function notifyReview(
  admin: AdminClient,
  task: Task,
  project: Project
): Promise<void> {
  const recipients = await getRecipients(admin, project.id, "onReview");
  if (recipients.length === 0) return;

  const subject = `Cần duyệt video: ${project.name}`;
  const text = [
    `Video mới cần duyệt cho dự án "${project.name}".`,
    `Task: ${task.id}`,
    `Mở review queue: ${appUrl()}/review`,
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,sans-serif;line-height:1.5">
      <h2 style="margin:0 0 8px">Cần duyệt video</h2>
      <p>Dự án <strong>${escapeHtml(project.name)}</strong> có video mới đang chờ duyệt.</p>
      <p>Task: <code>${escapeHtml(task.id)}</code></p>
      <p><a href="${appUrl()}/review">Mở review queue</a></p>
    </div>`;

  await Promise.allSettled(
    recipients.map(async (recipient) => {
      if (recipient.email) await sendEmail(recipient.email, subject, html);
      if (recipient.telegramChatId) {
        await sendTelegram(recipient.telegramChatId, text);
      }
    })
  );
}

export async function notifyPublish(
  admin: AdminClient,
  task: Task,
  project: Project,
  success: boolean
): Promise<void> {
  const recipients = await getRecipients(admin, project.id, "onPublish");
  if (recipients.length === 0) return;

  const subject = success
    ? `Đã đăng video: ${project.name}`
    : `Đăng video thất bại: ${project.name}`;
  const text = success
    ? `Video cho dự án "${project.name}" đã được gửi đến các mục tiêu đăng tải.\nTask: ${task.id}`
    : `Đăng video cho dự án "${project.name}" thất bại. Vui lòng kiểm tra task và thử lại.\nTask: ${task.id}`;

  const html = success
    ? `<div style="font-family:system-ui,sans-serif;line-height:1.5"><h2 style="margin:0 0 8px">Đã đăng video</h2><p>Dự án <strong>${escapeHtml(project.name)}</strong> đã được gửi đến các mục tiêu đăng tải.</p><p>Task: <code>${escapeHtml(task.id)}</code></p></div>`
    : `<div style="font-family:system-ui,sans-serif;line-height:1.5"><h2 style="margin:0 0 8px">Đăng video thất bại</h2><p>Dự án <strong>${escapeHtml(project.name)}</strong> chưa đăng được. Vui lòng kiểm tra task.</p><p>Task: <code>${escapeHtml(task.id)}</code></p></div>`;

  await Promise.allSettled(
    recipients.map(async (recipient) => {
      if (recipient.email) await sendEmail(recipient.email, subject, html);
      if (recipient.telegramChatId) await sendTelegram(recipient.telegramChatId, text);
    })
  );
}
