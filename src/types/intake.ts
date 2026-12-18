export type DisqualifierReason =
  | "reproductive"
  | "thyroid"
  | "pancreatitis"
  | "kidney_liver"
  | "not_ready"
  | "underage";

export type QuizStepId =
  | "goals"
  | "struggle_duration"
  | "current_situation"
  | "body_metrics"
  | "weight_change"
  | "conditions"
  | "reproductive_gate"
  | "contraindications_gate"
  | "current_meds"
  | "glp1_history"
  | "lifestyle"
  | "personalise"
  | "commitment"
  | "contact_consents"
  | "start_timing"
  | "analyzing"
  | "done";

export interface IntakeFormData {
  ref_code: string;

  // Goals & History
  goals: string[];
  struggle_duration: string;
  current_situation: string;

  // Body & Metrics
  height: number;
  weight: number;
  goal_weight: number;
  weight_change: string;

  // Health Screening
  conditions: string[];
  reproductive_status: string;
  contraindications: string[];

  // Medications & GLP-1
  on_meds: string;
  meds_list: string;
  glp_status: string;
  current_med_name: string;
  current_dose: string;
  med_duration: string;
  last_dose: string;
  glp_experience: string;
  commit_lumina: string;

  // Lifestyle
  diet: string;
  activity: string;
  worked_with_professional: string;

  // Personalise & Commitment
  priority: string;
  lifestyle_change: string;
  budget_intent: string;
  motivation: number;
  source: string;

  // Contact, Consents & Start Timing
  name: string;
  dob: string;
  gender: string;
  email: string;
  phone: string;
  state: string;
  consent_adult: boolean;
  consent_results: boolean;
  consent_accurate: boolean;
  consent_medical: boolean;
  start_timing: string;
}
