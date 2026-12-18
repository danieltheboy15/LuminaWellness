import type { IntakeSubmissionRecord, SubmissionStatus } from "../../types/cms";
import { getBMICategory } from "../../utils/intakeHelpers";

export const STATUS_OPTIONS: {
  value: SubmissionStatus;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: "new",
    label: "New",
    badgeClass: "bg-purple-50 text-[#330e53] border-purple-200"
  },
  {
    value: "in_review",
    label: "In Review",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200"
  },
  {
    value: "contacted",
    label: "Contacted",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200"
  },
  {
    value: "approved",
    label: "Approved",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200"
  },
  {
    value: "completed",
    label: "Completed",
    badgeClass: "bg-zinc-100 text-zinc-800 border-zinc-300"
  },
  {
    value: "archived",
    label: "Archived",
    badgeClass: "bg-zinc-50 text-zinc-500 border-zinc-200"
  }
];

export function getStatusMeta(status: SubmissionStatus) {
  return STATUS_OPTIONS.find((s) => s.value === status) ?? STATUS_OPTIONS[0];
}

export function formatDateTime(ms: number | null): string {
  if (!ms) return "—";
  try {
    return new Intl.DateTimeFormat("en-NG", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function normalizeWhatsAppDigits(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  if (digits.startsWith("234")) return digits;
  return digits;
}

export function buildDoctorToPatientWhatsAppUrl(rec: IntakeSubmissionRecord): string | null {
  const digits = normalizeWhatsAppDigits(rec.phone);
  if (!digits) return null;
  const firstName = rec.name.trim().split(/\s+/)[0] || "there";
  const text = `Hello ${firstName}, this is the Lumina Wellness medical team following up on your clinical assessment (ref ${rec.refCode}). We've reviewed your profile and are ready to discuss your next steps.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function formatStoredRecordSummary(rec: IntakeSubmissionRecord): string {
  const bmiCat = getBMICategory(rec.bmi || null).label;
  const listOrNone = (arr: string[]) => (arr.length ? arr.join(", ") : "None");
  return [
    `LUMINA CLINICAL INTAKE DOSSIER`,
    `Reference: ${rec.refCode}`,
    `Outcome: ${rec.outcome.toUpperCase()}${rec.disqualifierReason ? ` (${rec.disqualifierReason})` : ""}`,
    `Status: ${rec.status}`,
    `Submitted: ${formatDateTime(rec.createdAtMs)}`,
    ``,
    `PERSONAL`,
    `Name: ${rec.name || "—"}`,
    `DOB: ${rec.dob || "—"}`,
    `Gender: ${rec.gender || "—"}`,
    `Email: ${rec.email || "—"}`,
    `WhatsApp: ${rec.phone || "—"}`,
    `State: ${rec.state || "—"}`,
    `When to start: ${rec.startTiming || "—"}`,
    ``,
    `BODY & METRICS`,
    `Height: ${rec.height} cm | Weight: ${rec.weight} kg | Goal: ${rec.goalWeight} kg`,
    `BMI: ${rec.bmi} (${bmiCat}) | To Lose: ${rec.weightToLose} kg`,
    `12-month Weight Change: ${rec.weightChange || "—"}`,
    ``,
    `HISTORY`,
    `Struggle Duration: ${rec.struggleDuration || "—"}`,
    `Current Situation: ${rec.currentSituation || "—"}`,
    ``,
    `HEALTH SCREENING`,
    `Conditions: ${listOrNone(rec.conditions)}`,
    `Reproductive Status: ${rec.reproductiveStatus || "—"}`,
    `Contraindications: ${listOrNone(rec.contraindications)}`,
    ``,
    `MEDICATIONS & GLP-1`,
    `On Medications: ${rec.onMeds || "—"}${rec.medsList ? ` (${rec.medsList})` : ""}`,
    `GLP-1 Status: ${rec.glpStatus || "—"}`,
    `Current/Past Med: ${rec.currentMedName || "—"} | Dose: ${rec.currentDose || "—"}`,
    `Duration: ${rec.medDuration || "—"} | Last Dose: ${rec.lastDose || "—"} | Commit Lumina: ${rec.commitLumina || "—"}`,
    `Experience: ${rec.glpExperience || "—"}`,
    ``,
    `LIFESTYLE & PREFERENCES`,
    `Diet: ${rec.diet || "—"} | Activity: ${rec.activity || "—"} | Prior Professional: ${rec.workedWithProfessional || "—"}`,
    `Priority: ${rec.priority || "—"} | Lifestyle Openness: ${rec.lifestyleChange || "—"}`,
    `Investment Readiness: ${rec.budgetIntent || "—"} | Motivation: ${rec.motivation}/5`,
    `Goals: ${listOrNone(rec.goals)} | Source: ${rec.source || "—"}`,
    `Consents Confirmed: Adult=${rec.consentAdult}, Results=${rec.consentResults}, Accurate=${rec.consentAccurate}, Medical=${rec.consentMedical}`
  ].join("\n");
}

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportSubmissionsToCsv(records: IntakeSubmissionRecord[]) {
  const headers = [
    "Ref Code",
    "Submitted At",
    "Status",
    "Outcome",
    "Disqualifier Reason",
    "Full Name",
    "DOB",
    "Gender",
    "Email",
    "WhatsApp Phone",
    "State",
    "Start Timing",
    "Height (cm)",
    "Weight (kg)",
    "Goal Weight (kg)",
    "Weight To Lose (kg)",
    "BMI",
    "Weight Change (12m)",
    "Struggle Duration",
    "Current Situation",
    "Health Conditions",
    "Reproductive Status",
    "Contraindications",
    "On Medications",
    "Medications List",
    "GLP-1 Status",
    "GLP-1 Med Name",
    "GLP-1 Dose",
    "GLP-1 Duration",
    "GLP-1 Last Dose",
    "GLP-1 Experience",
    "Commit Lumina",
    "Diet",
    "Activity",
    "Worked With Professional",
    "Top Priority",
    "Lifestyle Change",
    "Budget Intent",
    "Motivation (1-5)",
    "Goals",
    "Source",
    "Consent Adult",
    "Consent Results",
    "Consent Accurate",
    "Consent Medical",
    "Assigned Doctor",
    "WhatsApp Contacted",
    "Clinical Notes"
  ];

  const rows = records.map((r) =>
    [
      r.refCode,
      formatDateTime(r.createdAtMs),
      r.status,
      r.outcome,
      r.disqualifierReason,
      r.name,
      r.dob,
      r.gender,
      r.email,
      r.phone,
      r.state,
      r.startTiming,
      r.height,
      r.weight,
      r.goalWeight,
      r.weightToLose,
      r.bmi,
      r.weightChange,
      r.struggleDuration,
      r.currentSituation,
      r.conditions.join("; "),
      r.reproductiveStatus,
      r.contraindications.join("; "),
      r.onMeds,
      r.medsList,
      r.glpStatus,
      r.currentMedName,
      r.currentDose,
      r.medDuration,
      r.lastDose,
      r.glpExperience,
      r.commitLumina,
      r.diet,
      r.activity,
      r.workedWithProfessional,
      r.priority,
      r.lifestyleChange,
      r.budgetIntent,
      r.motivation,
      r.goals.join("; "),
      r.source,
      r.consentAdult,
      r.consentResults,
      r.consentAccurate,
      r.consentMedical,
      r.assignedDoctor,
      r.whatsappSent,
      r.clinicalNotes
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  const csvContent = [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `lumina-intake-submissions-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
