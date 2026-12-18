import type { IntakeFormData } from "../types/intake";
import type { IntakeSubmissionRecord } from "../types/cms";
import { calculateBMI } from "../utils/intakeHelpers";

export interface SendReportResult {
  ok: boolean;
  configured?: boolean;
  alreadySent?: boolean;
  error?: string;
}

export async function sendIntakeReportFromQuiz(
  data: IntakeFormData,
  outcome: "eligible" | "disqualified" = "eligible",
  disqualifierReason = ""
): Promise<SendReportResult> {
  const email = data.email.trim();
  if (!email) {
    return { ok: false, error: "No email provided." };
  }

  const bmi = calculateBMI(data.height, data.weight);
  const weightToLose = Math.max(
    0,
    Math.round((Number(data.weight || 0) - Number(data.goal_weight || 0)) * 10) / 10
  );

  try {
    const res = await fetch("/api/intake/send-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        refCode: data.ref_code,
        outcome,
        disqualifierReason,
        name: data.name,
        dob: data.dob,
        gender: data.gender,
        email,
        phone: data.phone,
        state: data.state,
        startTiming: data.start_timing,
        height: data.height,
        weight: data.weight,
        goalWeight: data.goal_weight,
        bmi,
        weightToLose,
        weightChange: data.weight_change,
        struggleDuration: data.struggle_duration,
        currentSituation: data.current_situation,
        conditions: data.conditions,
        reproductiveStatus: data.reproductive_status,
        contraindications: data.contraindications,
        onMeds: data.on_meds,
        medsList: data.meds_list,
        glpStatus: data.glp_status,
        currentMedName: data.current_med_name,
        currentDose: data.current_dose,
        medDuration: data.med_duration,
        lastDose: data.last_dose,
        glpExperience: data.glp_experience,
        commitLumina: data.commit_lumina,
        diet: data.diet,
        activity: data.activity,
        workedWithProfessional: data.worked_with_professional,
        priority: data.priority,
        lifestyleChange: data.lifestyle_change,
        budgetIntent: data.budget_intent,
        motivation: data.motivation,
        goals: data.goals,
        source: data.source
      })
    });

    const json = (await res.json()) as SendReportResult;
    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error sending report."
    };
  }
}

export async function sendIntakeReportFromCMS(
  record: IntakeSubmissionRecord,
  idToken: string
): Promise<SendReportResult> {
  try {
    const res = await fetch("/api/cms/send-report", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`
      },
      body: JSON.stringify({
        refCode: record.refCode,
        outcome: record.outcome,
        disqualifierReason: record.disqualifierReason,
        name: record.name,
        dob: record.dob,
        gender: record.gender,
        email: record.email,
        phone: record.phone,
        state: record.state,
        startTiming: record.startTiming,
        height: record.height,
        weight: record.weight,
        goalWeight: record.goalWeight,
        bmi: record.bmi,
        weightToLose: record.weightToLose,
        weightChange: record.weightChange,
        struggleDuration: record.struggleDuration,
        currentSituation: record.currentSituation,
        conditions: record.conditions,
        reproductiveStatus: record.reproductiveStatus,
        contraindications: record.contraindications,
        onMeds: record.onMeds,
        medsList: record.medsList,
        glpStatus: record.glpStatus,
        currentMedName: record.currentMedName,
        currentDose: record.currentDose,
        medDuration: record.medDuration,
        lastDose: record.lastDose,
        glpExperience: record.glpExperience,
        commitLumina: record.commitLumina,
        diet: record.diet,
        activity: record.activity,
        workedWithProfessional: record.workedWithProfessional,
        priority: record.priority,
        lifestyleChange: record.lifestyleChange,
        budgetIntent: record.budgetIntent,
        motivation: record.motivation,
        goals: record.goals,
        source: record.source
      })
    });

    const json = (await res.json()) as SendReportResult;
    return json;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error sending report."
    };
  }
}
