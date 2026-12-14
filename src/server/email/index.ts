import "server-only";
import { emailConfigured, env } from "@/server/env";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Transactional email through Resend (https://resend.com). No-op returning false when not configured. */
export async function sendEmail(to: string, subject: string, lines: string[], cta?: { label: string; url: string }): Promise<boolean> {
  if (!emailConfigured()) return false;
  const html = `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f4ff;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;border-radius:20px;padding:28px">
<div style="font-weight:800;font-size:22px;color:#6638F5;margin-bottom:16px">✦ lumi</div>
${lines.map((l) => `<p style="font-size:16px;line-height:1.55;color:#1d1b33;margin:0 0 12px">${escape(l)}</p>`).join("")}
${cta ? `<a href="${escape(cta.url)}" style="display:inline-block;margin-top:8px;background:#6638F5;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:14px">${escape(cta.label)}</a>` : ""}
<p style="font-size:12px;color:#8b88a6;margin-top:24px">Recibes este correo porque activaste los recordatorios por email en Ajustes de Lumi.</p>
</div></body></html>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.emailFrom, to: [to], subject, html, text: [...lines, cta ? `${cta.label}: ${cta.url}` : ""].join("\n\n") }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error("[email] Resend error", res.status, (await res.text()).slice(0, 200));
    return res.ok;
  } catch (e) {
    console.error("[email] send failed", (e as Error).message);
    return false;
  }
}
