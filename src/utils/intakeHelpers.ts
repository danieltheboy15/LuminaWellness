import { DisqualifierReason, IntakeFormData } from "../types/intake";

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi",
  "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo",
  "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"
];

export const REPRODUCTIVE_DISQUALIFIERS = [
  "Pregnant or possibly pregnant",
  "Breastfeeding (within 6 months)"
];

export const CONTRAINDICATION_DISQUALIFIER_MAP: Record<string, DisqualifierReason> = {
  "Thyroid cancer or family history of thyroid cancer": "thyroid",
  "Pancreatitis (history of)": "pancreatitis",
  "Severe kidney or liver disease": "kidney_liver"
};

export const DISQUALIFIER_CONTENT: Record<
  DisqualifierReason,
  { title: string; subtitle: string; message: string; allowConsult?: boolean }
> = {
  reproductive: {
    title: "We can't proceed safely right now",
    subtitle: "Reproductive Safety Guideline",
    message:
      "GLP-1 and dual GIP/GLP-1 medications are not safe during pregnancy or while breastfeeding. Please speak with your doctor about safe nutrition and lifestyle options. We'll be right here when the timing is safe for you."
  },
  thyroid: {
    title: "Medical review required before starting",
    subtitle: "Thyroid Safety Screening",
    message:
      "A personal or family history of medullary thyroid cancer is a contraindication for GLP-1 medications. Please consult your doctor who can advise on safe, non-GLP-1 weight management options."
  },
  pancreatitis: {
    title: "We're unable to proceed safely",
    subtitle: "Pancreatitis Safety Screening",
    message:
      "A history of pancreatitis is a contraindication for GLP-1 medications. Please speak directly with your physician about safe weight management alternatives tailored to your medical history."
  },
  kidney_liver: {
    title: "Physician clearance required",
    subtitle: "Kidney & Liver Screening",
    message:
      "Severe kidney or liver conditions affect how GLP-1 medications are processed by the body. Please consult your doctor before considering any weight management medication."
  },
  not_ready: {
    title: "Come back whenever you're ready",
    subtitle: "Programme Readiness",
    message:
      "Lumina is a structured, medically guided wellness programme. Meaningful, lasting results require commitment when the time feels right for you — and we'll be here whenever you're ready to begin.",
    allowConsult: true
  },
  underage: {
    title: "Adults aged 18+ only",
    subtitle: "Age Eligibility",
    message:
      "Lumina Wellness weight management treatments are clinically intended strictly for adults aged 18 and above. Please consult a paediatric or family physician for adolescent guidance."
  }
};

export function generateRefCode(): string {
  const chars = "0123456789ABCDEF";
  let code = "";
  for (let i = 0; i < 12; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `LM-${code}`;
}

export function calculateBMI(heightCm: number, weightKg: number): number | null {
  if (!heightCm || !weightKg || heightCm < 100 || weightKg < 30) return null;
  const heightM = heightCm / 100;
  return Number((weightKg / (heightM * heightM)).toFixed(1));
}

export function getBMICategory(bmi: number | null): {
  label: string;
  tone: "neutral" | "purple" | "amber";
} {
  if (!bmi) return { label: "Enter metrics", tone: "neutral" };
  if (bmi < 18.5) return { label: "Underweight", tone: "amber" };
  if (bmi < 25) return { label: "Healthy Range", tone: "neutral" };
  if (bmi < 30) return { label: "Overweight", tone: "purple" };
  return { label: "Elevated BMI", tone: "purple" };
}

export function calculateAge(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

export function getEstimatedWeeks(weightKg: number, goalWeightKg: number): number {
  const diff = Math.max(0, weightKg - goalWeightKg);
  if (diff <= 0) return 4;
  return Math.max(4, Math.min(52, Math.round(diff / 0.85)));
}

export function formatIntakeWhatsAppMessage(data: IntakeFormData): string {
  const bmi = calculateBMI(data.height, data.weight);
  const weightToLose =
    data.weight && data.goal_weight
      ? `${Math.max(0, data.weight - data.goal_weight)} kg`
      : "N/A";
  const firstName = data.name.trim().split(/\s+/)[0] || "there";

  const joinOrNone = (arr?: string[]) =>
    arr && arr.length > 0 ? arr.join(", ") : "None selected";

  const val = (v?: string | number | null, fallback = "—") =>
    v !== undefined && v !== null && String(v).trim() !== "" ? String(v) : fallback;

  const lines: string[] = [
    `Hi, I'm ${firstName} (ref ${data.ref_code}). I've just completed my Lumina assessment and I'd like to speak with the team.`,
    "",
    "*PERSONAL*",
    `Name: ${val(data.name)}`,
    `DOB: ${val(data.dob)}`,
    `Gender: ${val(data.gender)}`,
    `Email: ${val(data.email)}`,
    `WhatsApp: ${val(data.phone)}`,
    `State: ${val(data.state)}`,
    `When to start: ${val(data.start_timing)}`,
    "",
    "*BODY & GOALS*",
    `Height: ${data.height ? `${data.height} cm` : "—"}`,
    `Weight: ${data.weight ? `${data.weight} kg` : "—"}`,
    `Goal: ${data.goal_weight ? `${data.goal_weight} kg` : "—"}`,
    `To lose: ${weightToLose}`,
    `BMI: ${bmi ?? "N/A"}`,
    `Weight change (yr): ${val(data.weight_change)}`,
    "",
    "*HISTORY*",
    `Struggling: ${val(data.struggle_duration)}`,
    `Situation: ${val(data.current_situation)}`,
    "",
    "*HEALTH*",
    `Conditions: ${joinOrNone(data.conditions)}`,
    `Reproductive: ${val(data.reproductive_status)}`,
    `Contraindications: ${joinOrNone(data.contraindications)}`,
    "",
    "*MEDICATIONS*",
    `On meds: ${val(data.on_meds)}`,
    ...(data.on_meds === "Yes" ? [`Meds: ${val(data.meds_list)}`] : []),
    "",
    "*GLP-1 HISTORY*",
    `Status: ${val(data.glp_status)}`,
    ...(data.glp_status && data.glp_status !== "I'm new and want to get started"
      ? [
          `Medication: ${val(data.current_med_name)}`,
          `Dose: ${val(data.current_dose)}`,
          `Duration: ${val(data.med_duration)}`,
          `Last dose: ${val(data.last_dose)}`,
          `Experience: ${val(data.glp_experience)}`,
          `Commit to Lumina: ${data.commit_lumina === "yes" ? "Yes" : "No"}`
        ]
      : []),
    "",
    "*LIFESTYLE*",
    `Diet: ${val(data.diet)}`,
    `Activity: ${val(data.activity)}`,
    `Worked with professional: ${val(data.worked_with_professional)}`,
    "",
    "*PREFERENCES*",
    `Priority: ${val(data.priority)}`,
    `Lifestyle changes: ${val(data.lifestyle_change)}`,
    `Investment readiness: ${val(data.budget_intent)}`,
    "",
    "*GOALS*",
    `Motivation: ${data.motivation ? `${data.motivation}/5` : "—"}`,
    `Goals: ${joinOrNone(data.goals)}`,
    `Source: ${val(data.source)}`,
    "",
    "*CONSENTS* ✅ All confirmed"
  ];

  return lines.join("\n");
}

export function getClinicalObservation(data: IntakeFormData): string {
  if (
    data.struggle_duration === "More than 2 years" ||
    data.current_situation.toLowerCase().includes("tried diets")
  ) {
    return "A weight that won't budge is your biggest challenge. Treatment works on the biology behind it.";
  }

  const relevantConditions = data.conditions.filter(
    (c) => c !== "None of the above" && c !== "Prefer not to say"
  );
  if (relevantConditions.length > 0) {
    return "Underlying metabolic factors can make progress feel harder than it should be. Our medical team will review your health history to guide safe next steps.";
  }

  if (data.glp_status && data.glp_status !== "I'm new and want to get started") {
    return "Your prior GLP-1 experience gives our doctors helpful context. They will review your past dose and response before recommending your next step.";
  }

  return "A weight that won't budge is your biggest challenge. Treatment works on the biology behind it.";
}

