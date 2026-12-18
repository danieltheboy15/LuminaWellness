export type SubmissionStatus =
  | "new"
  | "in_review"
  | "contacted"
  | "approved"
  | "completed"
  | "archived";

export type SubmissionOutcome = "eligible" | "disqualified";

export type AdminRole = "admin" | "doctor" | "coordinator";

export interface IntakeSubmissionRecord {
  id: string;
  refCode: string;
  status: SubmissionStatus;
  outcome: SubmissionOutcome;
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
  bmi: number;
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
  consentAdult: boolean;
  consentResults: boolean;
  consentAccurate: boolean;
  consentMedical: boolean;
  clinicalNotes: string;
  assignedDoctor: string;
  whatsappSent: boolean;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export interface ClinicalNoteRecord {
  id: string;
  authorUid: string;
  authorEmail: string;
  authorName: string;
  text: string;
  createdAtMs: number | null;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: AdminRole;
  addedBy: string;
  createdAtMs: number | null;
}

export interface CMSCounts {
  total: number;
  newCount: number;
  eligibleCount: number;
  readyNowCount: number;
  avgBmi: number | null;
}
