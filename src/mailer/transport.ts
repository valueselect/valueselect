import nodemailer from "nodemailer";
import { config } from "../config.js";

let cached: nodemailer.Transporter | null = null;

export function transport(): nodemailer.Transporter {
  if (cached) return cached;
  cached = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: config.smtp.user
      ? { user: config.smtp.user, pass: config.smtp.pass }
      : undefined,
  });
  return cached;
}

export interface SendArgs {
  subject: string;
  html: string;
  text: string;
}

export async function sendDigestEmail(args: SendArgs): Promise<string> {
  if (!config.smtp.to) throw new Error("DIGEST_TO is not configured");
  const t = transport();
  const info = await t.sendMail({
    from: config.smtp.from,
    to: config.smtp.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
  });
  return info.messageId;
}
