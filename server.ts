import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express, { type Request, type Response } from "express";
import { Resend } from "resend";
import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

interface IntakeReportPayload {
  refCode: string;
  outcome: "eligible" | "disqualified";
  disqualifierReason: string;
  name: string;
  dob: string;
  gender: string;
  email: string;
  phone: string;
  state: string;
  startTiming: string;
  height: number;
  weight: number;
  goalWeight: number;
  bmi: number | null;
  weightToLose: number;
  weightChange: string;
  struggleDuration: string;
  currentSituation: string;
  conditions: string[];
  reproductiveStatus: string;
  contraindications: string[];
  onMeds: string;
  medsList: string;
  glpStatus: string;
  currentMedName: string;
  currentDose: string;
  medDuration: string;
  lastDose: string;
  glpExperience: string;
  commitLumina: string;
  diet: string;
  activity: string;
  workedWithProfessional: string;
  priority: string;
  lifestyleChange: string;
  budgetIntent: string;
  motivation: number;
  goals: string[];
  source: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REF_CODE_REGEX = /^LM-[A-Z0-9]{6,20}$/i;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_PER_IP = 8;
const ALLOWED_ADMIN_EMAILS = new Set([
  "fatunsed@gmail.com",
  "contact@luminawellness.ng"
]);

const ipSendLog = new Map<string, number[]>();
const sentRefCodes = new Map<string, number>();

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === "string" ? parsed.projectId : "";
  } catch {
    return "";
  }
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp =
  firebaseProjectId && firebaseProjectId !== "remixed-project-id"
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

function clampStr(value: unknown, maxLen: number): string {
  const s = typeof value === "string" ? value.trim() : String(value ?? "").trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampStringList(value: unknown, maxItems = 15, maxLen = 150): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, maxItems)
    .map((item) => clampStr(item, maxLen))
    .filter((item) => item.length > 0);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizePayload(raw: unknown): IntakeReportPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;

  const refCode = clampStr(r.refCode, 32).toUpperCase();
  const email = clampStr(r.email, 180);

  if (!REF_CODE_REGEX.test(refCode) || !EMAIL_REGEX.test(email)) {
    return null;
  }

  const height = clampNum(r.height, 0, 300);
  const weight = clampNum(r.weight, 0, 500);
  const goalWeight = clampNum(r.goalWeight, 0, 500);
  const computedBmi =
    height >= 100 && weight >= 30
      ? Number((weight / ((height / 100) * (height / 100))).toFixed(1))
      : null;

  return {
    refCode,
    outcome: r.outcome === "disqualified" ? "disqualified" : "eligible",
    disqualifierReason: clampStr(r.disqualifierReason, 64),
    name: clampStr(r.name, 160),
    dob: clampStr(r.dob, 32),
    gender: clampStr(r.gender, 40),
    email,
    phone: clampStr(r.phone, 40),
    state: clampStr(r.state, 60),
    startTiming: clampStr(r.startTiming, 120),
    height,
    weight,
    goalWeight,
    bmi: computedBmi,
    weightToLose: Math.max(0, Math.round((weight - goalWeight) * 10) / 10),
    weightChange: clampStr(r.weightChange, 100),
    struggleDuration: clampStr(r.struggleDuration, 100),
    currentSituation: clampStr(r.currentSituation, 240),
    conditions: clampStringList(r.conditions),
    reproductiveStatus: clampStr(r.reproductiveStatus, 120),
    contraindications: clampStringList(r.contraindications),
    onMeds: clampStr(r.onMeds, 20),
    medsList: clampStr(r.medsList, 1500),
    glpStatus: clampStr(r.glpStatus, 160),
    currentMedName: clampStr(r.currentMedName, 160),
    currentDose: clampStr(r.currentDose, 80),
    medDuration: clampStr(r.medDuration, 80),
    lastDose: clampStr(r.lastDose, 80),
    glpExperience: clampStr(r.glpExperience, 500),
    commitLumina: clampStr(r.commitLumina, 20),
    diet: clampStr(r.diet, 120),
    activity: clampStr(r.activity, 120),
    workedWithProfessional: clampStr(r.workedWithProfessional, 20),
    priority: clampStr(r.priority, 80),
    lifestyleChange: clampStr(r.lifestyleChange, 120),
    budgetIntent: clampStr(r.budgetIntent, 160),
    motivation: clampNum(r.motivation, 0, 5),
    goals: clampStringList(r.goals),
    source: clampStr(r.source, 120)
  };
}

function getClientIp(req: Request): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.ip || "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipSendLog.get(ip) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT_MAX_PER_IP) {
    ipSendLog.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipSendLog.set(ip, recent);
  return false;
}

function renderRow(label: string, value: string): string {
  const safeVal = value.trim() ? escapeHtml(value) : "—";
  return `
    <tr>
      <td style="padding:10px 12px;border-bottom:1px solid #efeaf5;color:#6b7280;font-size:13px;width:40%;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #efeaf5;color:#18181b;font-size:13px;font-weight:600;vertical-align:top;">${safeVal}</td>
    </tr>
  `;
}

function renderSection(title: string, rowsHtml: string): string {
  return `
    <div style="margin-top:22px;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;background:#ffffff;">
      <div style="background:#faf7fc;padding:10px 14px;border-bottom:1px solid #e9dff3;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#330e53;">
        ${escapeHtml(title)}
      </div>
      <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
        ${rowsHtml}
      </table>
    </div>
  `;
}

function buildIntakeReportEmail(p: IntakeReportPayload): {
  subject: string;
  html: string;
  text: string;
} {
  const firstName = p.name.split(/\s+/)[0] || "there";
  const safeFirst = escapeHtml(firstName);
  const safeRef = escapeHtml(p.refCode);
  const bmiStr = p.bmi !== null ? String(p.bmi) : "—";

  const whatsappText = `Hi, I'm ${firstName} (ref ${p.refCode}). I've just completed my Lumina assessment and I'd like to speak with the team.`;
  const whatsappUrl = `https://wa.me/2349072081918?text=${encodeURIComponent(whatsappText)}`;

  const listStr = (arr: string[]) => (arr.length > 0 ? arr.join(", ") : "None selected");

  const glpRows = [
    renderRow("GLP-1 Status", p.glpStatus || "—"),
    ...(p.glpStatus && p.glpStatus !== "I'm new and want to get started"
      ? [
          renderRow("Medication", p.currentMedName || "—"),
          renderRow("Current / Last Dose", p.currentDose || "—"),
          renderRow("Duration", p.medDuration || "—"),
          renderRow("Last Dose", p.lastDose || "—"),
          renderRow("Experience With Medication", p.glpExperience || "—"),
          renderRow("Continue Exclusively with Lumina", p.commitLumina === "yes" ? "Yes" : "No")
        ]
      : [])
  ].join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Your Lumina Clinical Intake Report</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e4e7;">
          <tr>
            <td style="background:#330e53;padding:28px 28px 24px;color:#ffffff;">
              <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#e9d5ff;font-weight:700;">Lumina Wellness · Clinical Intake Report</p>
              <h1 style="margin:8px 0 6px;font-size:24px;line-height:1.25;font-weight:800;color:#ffffff;">
                ${safeFirst}, Your Intake Summary Is Ready
              </h1>
              <p style="margin:0;font-size:13px;color:#f3e8ff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                Reference: ${safeRef}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 28px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#faf7fc;border:1px solid #e5d8f2;border-radius:14px;text-align:center;">
                <tr>
                  <td style="padding:18px 12px;width:33.3%;border-right:1px solid #e9dff3;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;font-weight:600;">BMI</div>
                    <div style="font-size:26px;font-weight:800;color:#330e53;margin-top:4px;">${escapeHtml(bmiStr)}</div>
                  </td>
                  <td style="padding:18px 12px;width:33.3%;border-right:1px solid #e9dff3;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;font-weight:600;">Current Weight</div>
                    <div style="font-size:22px;font-weight:800;color:#18181b;margin-top:6px;">${p.weight ? `${escapeHtml(String(p.weight))} kg` : "—"}</div>
                  </td>
                  <td style="padding:18px 12px;width:33.3%;">
                    <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#6b7280;font-weight:600;">Goal Weight</div>
                    <div style="font-size:22px;font-weight:800;color:#18181b;margin-top:6px;">${p.goalWeight ? `${escapeHtml(String(p.goalWeight))} kg` : "—"}</div>
                  </td>
                </tr>
              </table>

              <p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#3f3f46;">
                Thank you for completing your clinical intake assessment with Lumina Wellness. Below is a full copy of the details you submitted for our medical team&apos;s review.
              </p>

              <div style="margin:20px 0 6px;text-align:center;">
                <a href="${escapeHtml(whatsappUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#25D366;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:14px 28px;border-radius:999px;">
                  Share Your Results With Us on WhatsApp
                </a>
              </div>

              ${renderSection(
                "Personal & Contact Details",
                [
                  renderRow("Full Name", p.name),
                  renderRow("Date of Birth", p.dob),
                  renderRow("Gender", p.gender),
                  renderRow("Email", p.email),
                  renderRow("WhatsApp Number", p.phone),
                  renderRow("Delivery State", p.state),
                  renderRow("When to Start", p.startTiming)
                ].join("")
              )}

              ${renderSection(
                "Body Metrics & Weight History",
                [
                  renderRow("Height", p.height ? `${p.height} cm` : "—"),
                  renderRow("Current Weight", p.weight ? `${p.weight} kg` : "—"),
                  renderRow("Goal Weight", p.goalWeight ? `${p.goalWeight} kg` : "—"),
                  renderRow("Weight to Lose", `${p.weightToLose} kg`),
                  renderRow("Calculated BMI", bmiStr),
                  renderRow("12-Month Weight Trend", p.weightChange),
                  renderRow("Struggle Duration", p.struggleDuration),
                  renderRow("Current Situation", p.currentSituation)
                ].join("")
              )}

              ${renderSection(
                "Health & Safety Screening",
                [
                  renderRow("Health Conditions", listStr(p.conditions)),
                  renderRow("Reproductive Status", p.reproductiveStatus),
                  renderRow("Contraindications Screened", listStr(p.contraindications)),
                  renderRow("On Other Medications?", p.onMeds),
                  ...(p.onMeds === "Yes" ? [renderRow("Current Medications", p.medsList)] : [])
                ].join("")
              )}

              ${renderSection("GLP-1 / Treatment History", glpRows)}

              ${renderSection(
                "Lifestyle, Preferences & Goals",
                [
                  renderRow("Diet Pattern", p.diet),
                  renderRow("Activity Level", p.activity),
                  renderRow("Worked With Professional", p.workedWithProfessional),
                  renderRow("Top Priority", p.priority),
                  renderRow("Lifestyle Openness", p.lifestyleChange),
                  renderRow("Investment Readiness", p.budgetIntent),
                  renderRow("Motivation", p.motivation ? `${p.motivation} / 5` : "—"),
                  renderRow("Selected Goals", listStr(p.goals)),
                  renderRow("Referral Source", p.source)
                ].join("")
              )}

              <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#71717a;text-align:center;">
                Lumina Wellness · Confidential Patient Assessment Record<br />
                Questions? Reply on WhatsApp at 09072081918 or visit www.luminawellness.ng
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `Lumina Wellness — Clinical Intake Report`,
    `Reference: ${p.refCode}`,
    ``,
    `Hi ${firstName},`,
    `Here is a copy of the clinical intake assessment you submitted to Lumina Wellness.`,
    ``,
    `BMI: ${bmiStr} | Current Weight: ${p.weight} kg | Goal Weight: ${p.goalWeight} kg`,
    `When to start: ${p.startTiming || "—"}`,
    `State: ${p.state || "—"} | WhatsApp: ${p.phone || "—"}`,
    `Health Conditions: ${listStr(p.conditions)}`,
    `Contraindications: ${listStr(p.contraindications)}`,
    `GLP-1 Status: ${p.glpStatus || "—"}`,
    `Goals: ${listStr(p.goals)}`,
    ``,
    `Share your results with us on WhatsApp: ${whatsappUrl}`
  ].join("\n");

  return {
    subject: `Your Lumina Wellness Intake Report (${p.refCode})`,
    html,
    text
  };
}

function formatPhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length >= 10) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

function buildTeamNotificationEmail(
  p: IntakeReportPayload,
  appOrigin: string
): {
  subject: string;
  html: string;
  text: string;
} {
  const bmiStr = p.bmi !== null ? String(p.bmi) : "—";
  const listStr = (arr: string[]) => (arr.length > 0 ? arr.join(", ") : "None selected");
  const safeName = escapeHtml(p.name || "New Patient");
  const safeRef = escapeHtml(p.refCode);
  const waPhone = formatPhoneForWhatsApp(p.phone);
  const waGreeting = `Hi ${p.name.split(/\s+/)[0] || "there"}, thank you for completing your Lumina Wellness intake assessment (${p.refCode}). Our medical team has reviewed your details and would love to guide you on your next steps.`;
  const patientWaUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waGreeting)}`
    : "";
  const cmsUrl = appOrigin ? `${appOrigin.replace(/\/+$/, "")}/cms` : "";

  const glpRows = [
    renderRow("GLP-1 Status", p.glpStatus || "—"),
    ...(p.glpStatus && p.glpStatus !== "I'm new and want to get started"
      ? [
          renderRow("Medication", p.currentMedName || "—"),
          renderRow("Current / Last Dose", p.currentDose || "—"),
          renderRow("Duration", p.medDuration || "—"),
          renderRow("Last Dose", p.lastDose || "—"),
          renderRow("Experience With Medication", p.glpExperience || "—"),
          renderRow("Commit Exclusively to Lumina", p.commitLumina === "yes" ? "Yes" : "No")
        ]
      : [])
  ].join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>New Lumina Intake Submission (${safeRef})</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f3fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e4e4e7;">
          <tr>
            <td style="background:#330e53;padding:24px 28px;color:#ffffff;">
              <p style="margin:0;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#e9d5ff;font-weight:700;">New Clinical Intake Submission</p>
              <h1 style="margin:8px 0 6px;font-size:22px;line-height:1.25;font-weight:800;color:#ffffff;">
                ${safeName} · ${escapeHtml(p.state || "Nigeria")}
              </h1>
              <p style="margin:0;font-size:13px;color:#f3e8ff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                Ref: ${safeRef} · Start Timeline: ${escapeHtml(p.startTiming || "Not specified")}
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 28px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#faf7fc;border:1px solid #e5d8f2;border-radius:14px;text-align:center;">
                <tr>
                  <td style="padding:16px 10px;width:25%;border-right:1px solid #e9dff3;">
                    <div style="font-size:11px;text-transform:uppercase;color:#6b7280;font-weight:600;">BMI</div>
                    <div style="font-size:22px;font-weight:800;color:#330e53;margin-top:4px;">${escapeHtml(bmiStr)}</div>
                  </td>
                  <td style="padding:16px 10px;width:25%;border-right:1px solid #e9dff3;">
                    <div style="font-size:11px;text-transform:uppercase;color:#6b7280;font-weight:600;">Current</div>
                    <div style="font-size:18px;font-weight:800;color:#18181b;margin-top:6px;">${p.weight ? `${escapeHtml(String(p.weight))} kg` : "—"}</div>
                  </td>
                  <td style="padding:16px 10px;width:25%;border-right:1px solid #e9dff3;">
                    <div style="font-size:11px;text-transform:uppercase;color:#6b7280;font-weight:600;">Goal</div>
                    <div style="font-size:18px;font-weight:800;color:#18181b;margin-top:6px;">${p.goalWeight ? `${escapeHtml(String(p.goalWeight))} kg` : "—"}</div>
                  </td>
                  <td style="padding:16px 10px;width:25%;">
                    <div style="font-size:11px;text-transform:uppercase;color:#6b7280;font-weight:600;">To Lose</div>
                    <div style="font-size:18px;font-weight:800;color:#18181b;margin-top:6px;">${escapeHtml(String(p.weightToLose))} kg</div>
                  </td>
                </tr>
              </table>

              <div style="margin:20px 0 6px;text-align:center;">
                ${
                  patientWaUrl
                    ? `<a href="${escapeHtml(patientWaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#25D366;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:12px 22px;border-radius:999px;margin:4px;">Message Patient on WhatsApp</a>`
                    : ""
                }
                ${
                  cmsUrl
                    ? `<a href="${escapeHtml(cmsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#330e53;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:12px 22px;border-radius:999px;margin:4px;">Open Clinical CMS</a>`
                    : ""
                }
              </div>

              ${renderSection(
                "Patient & Contact",
                [
                  renderRow("Full Name", p.name),
                  renderRow("Date of Birth", p.dob),
                  renderRow("Gender", p.gender),
                  renderRow("Email", p.email),
                  renderRow("WhatsApp Number", p.phone),
                  renderRow("Delivery State", p.state),
                  renderRow("When to Start", p.startTiming),
                  renderRow("Screening Outcome", p.outcome === "eligible" ? "Eligible" : `Hold: ${p.disqualifierReason}`)
                ].join("")
              )}

              ${renderSection(
                "Body Metrics & Weight History",
                [
                  renderRow("Height", p.height ? `${p.height} cm` : "—"),
                  renderRow("Current Weight", p.weight ? `${p.weight} kg` : "—"),
                  renderRow("Goal Weight", p.goalWeight ? `${p.goalWeight} kg` : "—"),
                  renderRow("Calculated BMI", bmiStr),
                  renderRow("12-Month Weight Trend", p.weightChange),
                  renderRow("Struggle Duration", p.struggleDuration),
                  renderRow("Current Situation", p.currentSituation)
                ].join("")
              )}

              ${renderSection(
                "Health, Medications & GLP-1 History",
                [
                  renderRow("Conditions", listStr(p.conditions)),
                  renderRow("Reproductive Status", p.reproductiveStatus),
                  renderRow("Contraindications", listStr(p.contraindications)),
                  renderRow("On Other Medications?", p.onMeds),
                  ...(p.onMeds === "Yes" ? [renderRow("Medications List", p.medsList)] : []),
                  glpRows
                ].join("")
              )}

              ${renderSection(
                "Lifestyle, Preferences & Goals",
                [
                  renderRow("Diet Pattern", p.diet),
                  renderRow("Activity Level", p.activity),
                  renderRow("Prior Professional Support", p.workedWithProfessional),
                  renderRow("Top Priority", p.priority),
                  renderRow("Lifestyle Openness", p.lifestyleChange),
                  renderRow("Investment Readiness", p.budgetIntent),
                  renderRow("Motivation Score", p.motivation ? `${p.motivation} / 5` : "—"),
                  renderRow("Selected Goals", listStr(p.goals)),
                  renderRow("Referral Source", p.source)
                ].join("")
              )}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    `NEW LUMINA WELLNESS INTAKE SUBMISSION (${p.refCode})`,
    ``,
    `Patient: ${p.name || "—"}`,
    `Phone / WhatsApp: ${p.phone || "—"}`,
    `Email: ${p.email}`,
    `State: ${p.state || "—"}`,
    `When to Start: ${p.startTiming || "—"}`,
    `BMI: ${bmiStr} | Weight: ${p.weight} kg -> ${p.goalWeight} kg`,
    `Conditions: ${listStr(p.conditions)}`,
    `GLP-1 Status: ${p.glpStatus || "—"}`,
    `Investment Readiness: ${p.budgetIntent || "—"}`,
    ...(cmsUrl ? [``, `Open Clinical CMS: ${cmsUrl}`] : [])
  ].join("\n");

  return {
    subject: `New Intake: ${p.name || "Patient"} (${p.refCode}) · BMI ${bmiStr}`,
    html,
    text
  };
}

function getSafeAppOrigin(req: Request): string {
  const configuredUrl = process.env.APP_URL?.trim();
  if (configuredUrl && /^https?:\/\//i.test(configuredUrl) && !configuredUrl.includes("MY_APP_URL")) {
    return configuredUrl;
  }
  const host = req.get("host");
  if (!host) return "";
  const proto = req.protocol === "https" || req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
  return `${proto}://${host}`;
}

async function dispatchResendReport(
  payload: IntakeReportPayload,
  options?: { notifyAdmin?: boolean; appOrigin?: string }
): Promise<{
  ok: boolean;
  configured: boolean;
  id?: string;
  adminNotified?: boolean;
  error?: string;
}> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      error: "RESEND_API_KEY is not configured on the server."
    };
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "Lumina Wellness <onboarding@resend.dev>";
  const adminEmail =
    process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || "contact@luminawellness.ng";

  const resend = new Resend(apiKey);
  const patientEmailContent = buildIntakeReportEmail(payload);

  const sendPromises: Promise<{ target: "patient" | "admin"; id?: string; error?: string }>[] = [
    resend.emails
      .send({
        from: fromEmail,
        to: [payload.email],
        replyTo: adminEmail,
        subject: patientEmailContent.subject,
        html: patientEmailContent.html,
        text: patientEmailContent.text
      })
      .then(({ data, error }) => ({
        target: "patient" as const,
        id: data?.id,
        error: error?.message
      }))
  ];

  if (options?.notifyAdmin && EMAIL_REGEX.test(adminEmail)) {
    const adminContent = buildTeamNotificationEmail(
      payload,
      options.appOrigin || ""
    );
    sendPromises.push(
      resend.emails
        .send({
          from: fromEmail,
          to: [adminEmail],
          replyTo: payload.email,
          subject: adminContent.subject,
          html: adminContent.html,
          text: adminContent.text
        })
        .then(({ data, error }) => ({
          target: "admin" as const,
          id: data?.id,
          error: error?.message
        }))
    );
  }

  const settled = await Promise.allSettled(sendPromises);
  let patientResult: { id?: string; error?: string } = {};
  let adminResult: { id?: string; error?: string } = {};

  for (const item of settled) {
    if (item.status === "fulfilled") {
      if (item.value.target === "patient") {
        patientResult = item.value;
      } else {
        adminResult = item.value;
      }
    } else {
      const reason =
        item.reason instanceof Error ? item.reason.message : "Resend delivery failed.";
      if (!patientResult.id && !patientResult.error) {
        patientResult.error = reason;
      } else {
        adminResult.error = reason;
      }
    }
  }

  const patientOk = Boolean(patientResult.id) && !patientResult.error;
  const adminOk = Boolean(adminResult.id) && !adminResult.error;

  if (!patientOk && !adminOk) {
    return {
      ok: false,
      configured: true,
      adminNotified: false,
      error: patientResult.error || adminResult.error || "Resend failed to deliver email."
    };
  }

  return {
    ok: true,
    configured: true,
    id: patientResult.id || adminResult.id,
    adminNotified: adminOk
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === "production";

  app.set("trust proxy", true);
  app.use(express.json({ limit: "64kb" }));

  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Public intake completion report email + contact@luminawellness.ng team alert
  app.post("/api/intake/send-report", async (req: Request, res: Response) => {
    const payload = sanitizePayload(req.body);
    if (!payload) {
      res.status(400).json({
        ok: false,
        error: "Valid reference code and recipient email address are required."
      });
      return;
    }

    const clientIp = getClientIp(req);
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        ok: false,
        error: "Too many email report requests. Please wait a few minutes."
      });
      return;
    }

    const existingTs = sentRefCodes.get(payload.refCode);
    if (existingTs && Date.now() - existingTs < 60 * 60 * 1000) {
      res.json({ ok: true, alreadySent: true });
      return;
    }

    try {
      const result = await dispatchResendReport(payload, {
        notifyAdmin: true,
        appOrigin: getSafeAppOrigin(req)
      });
      if (!result.configured) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: result.error
        });
        return;
      }
      if (!result.ok) {
        res.status(502).json({
          ok: false,
          configured: true,
          error: result.error
        });
        return;
      }

      sentRefCodes.set(payload.refCode, Date.now());
      res.json({
        ok: true,
        id: result.id,
        adminNotified: Boolean(result.adminNotified)
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : "Failed to send report email."
      });
    }
  });

  // Authenticated CMS endpoint to send/resend patient intake report email
  app.post("/api/cms/send-report", async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!token || !adminApp) {
      res.status(401).json({ ok: false, error: "Authentication required." });
      return;
    }

    try {
      const decoded = await getAuth(adminApp).verifyIdToken(token);
      const userEmail = (decoded.email || "").toLowerCase();
      if (!userEmail || !ALLOWED_ADMIN_EMAILS.has(userEmail)) {
        res.status(403).json({ ok: false, error: "Unauthorized CMS account." });
        return;
      }
    } catch {
      res.status(401).json({ ok: false, error: "Invalid or expired session token." });
      return;
    }

    const payload = sanitizePayload(req.body);
    if (!payload) {
      res.status(400).json({
        ok: false,
        error: "Patient record is missing a valid email address or reference code."
      });
      return;
    }

    try {
      const result = await dispatchResendReport(payload);
      if (!result.configured) {
        res.status(503).json({
          ok: false,
          configured: false,
          error: result.error
        });
        return;
      }
      if (!result.ok) {
        res.status(502).json({
          ok: false,
          configured: true,
          error: result.error
        });
        return;
      }

      res.json({ ok: true, id: result.id });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : "Failed to send report email."
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (req: Request, res: Response) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ ok: false, error: "Not found" });
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
