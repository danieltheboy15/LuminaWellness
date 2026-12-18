import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  serverTimestamp,
  getCountFromServer,
  getAggregateFromServer,
  average,
  Timestamp,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type DocumentData
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import type { IntakeFormData } from "../types/intake";
import { calculateBMI } from "../utils/intakeHelpers";
import type {
  AdminRole,
  AdminUserRecord,
  CMSCounts,
  ClinicalNoteRecord,
  IntakeSubmissionRecord,
  SubmissionOutcome,
  SubmissionStatus
} from "../types/cms";

export const PRIMARY_BOOTSTRAP_ADMIN_EMAIL = "fatunsed@gmail.com";
export const BOOTSTRAP_ADMIN_EMAILS = [
  "fatunsed@gmail.com",
  "contact@luminawellness.ng"
];

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write"
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

void testConnection();

function clampStr(value: unknown, maxLen: number): string {
  const s = typeof value === "string" ? value.trim() : String(value ?? "").trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampStringArray(arr: unknown, maxItems = 15, maxItemLen = 150): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .slice(0, maxItems)
    .map((item) => clampStr(item, maxItemLen))
    .filter((item) => item.length > 0);
}

function timestampToMs(ts: unknown): number | null {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts && typeof ts === "object" && "toMillis" in ts && typeof (ts as { toMillis: () => number }).toMillis === "function") {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return null;
}

function mapSubmissionDoc(docSnap: QueryDocumentSnapshot<DocumentData>): IntakeSubmissionRecord {
  const d = docSnap.data();
  return {
    id: docSnap.id,
    refCode: typeof d.refCode === "string" ? d.refCode : docSnap.id,
    status: (d.status as SubmissionStatus) || "new",
    outcome: (d.outcome as SubmissionOutcome) || "eligible",
    disqualifierReason: typeof d.disqualifierReason === "string" ? d.disqualifierReason : "",
    name: typeof d.name === "string" ? d.name : "",
    dob: typeof d.dob === "string" ? d.dob : "",
    gender: typeof d.gender === "string" ? d.gender : "",
    email: typeof d.email === "string" ? d.email : "",
    phone: typeof d.phone === "string" ? d.phone : "",
    state: typeof d.state === "string" ? d.state : "",
    startTiming: typeof d.startTiming === "string" ? d.startTiming : "",
    height: typeof d.height === "number" ? d.height : 0,
    weight: typeof d.weight === "number" ? d.weight : 0,
    goalWeight: typeof d.goalWeight === "number" ? d.goalWeight : 0,
    bmi: typeof d.bmi === "number" ? d.bmi : 0,
    weightToLose: typeof d.weightToLose === "number" ? d.weightToLose : 0,
    weightChange: typeof d.weightChange === "string" ? d.weightChange : "",
    struggleDuration: typeof d.struggleDuration === "string" ? d.struggleDuration : "",
    currentSituation: typeof d.currentSituation === "string" ? d.currentSituation : "",
    conditions: Array.isArray(d.conditions) ? d.conditions.map(String) : [],
    reproductiveStatus: typeof d.reproductiveStatus === "string" ? d.reproductiveStatus : "",
    contraindications: Array.isArray(d.contraindications) ? d.contraindications.map(String) : [],
    onMeds: typeof d.onMeds === "string" ? d.onMeds : "",
    medsList: typeof d.medsList === "string" ? d.medsList : "",
    glpStatus: typeof d.glpStatus === "string" ? d.glpStatus : "",
    currentMedName: typeof d.currentMedName === "string" ? d.currentMedName : "",
    currentDose: typeof d.currentDose === "string" ? d.currentDose : "",
    medDuration: typeof d.medDuration === "string" ? d.medDuration : "",
    lastDose: typeof d.lastDose === "string" ? d.lastDose : "",
    glpExperience: typeof d.glpExperience === "string" ? d.glpExperience : "",
    commitLumina: typeof d.commitLumina === "string" ? d.commitLumina : "",
    diet: typeof d.diet === "string" ? d.diet : "",
    activity: typeof d.activity === "string" ? d.activity : "",
    workedWithProfessional: typeof d.workedWithProfessional === "string" ? d.workedWithProfessional : "",
    priority: typeof d.priority === "string" ? d.priority : "",
    lifestyleChange: typeof d.lifestyleChange === "string" ? d.lifestyleChange : "",
    budgetIntent: typeof d.budgetIntent === "string" ? d.budgetIntent : "",
    motivation: typeof d.motivation === "number" ? d.motivation : 0,
    goals: Array.isArray(d.goals) ? d.goals.map(String) : [],
    source: typeof d.source === "string" ? d.source : "",
    consentAdult: Boolean(d.consentAdult),
    consentResults: Boolean(d.consentResults),
    consentAccurate: Boolean(d.consentAccurate),
    consentMedical: Boolean(d.consentMedical),
    clinicalNotes: typeof d.clinicalNotes === "string" ? d.clinicalNotes : "",
    assignedDoctor: typeof d.assignedDoctor === "string" ? d.assignedDoctor : "",
    whatsappSent: Boolean(d.whatsappSent),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt)
  };
}

export async function saveIntakeSubmission(
  data: IntakeFormData,
  outcome: SubmissionOutcome,
  disqualifierReason = ""
): Promise<void> {
  const safeRefCode = clampStr(data.ref_code, 32).replace(/[^a-zA-Z0-9_-]/g, "");
  if (safeRefCode.length < 6) {
    throw new Error("Invalid assessment reference code.");
  }

  const bmiVal = calculateBMI(data.height, data.weight) ?? 0;
  const weightToLoseVal = Math.max(
    0,
    Math.round((clampNum(data.weight, 0, 500) - clampNum(data.goal_weight, 0, 500)) * 10) / 10
  );

  const payload = {
    refCode: safeRefCode,
    status: "new",
    outcome,
    disqualifierReason: clampStr(disqualifierReason, 64),
    name: clampStr(data.name, 160),
    dob: clampStr(data.dob, 32),
    gender: clampStr(data.gender, 40),
    email: clampStr(data.email, 180),
    phone: clampStr(data.phone, 40),
    state: clampStr(data.state, 60),
    startTiming: clampStr(data.start_timing, 120),
    height: clampNum(data.height, 0, 300),
    weight: clampNum(data.weight, 0, 500),
    goalWeight: clampNum(data.goal_weight, 0, 500),
    bmi: clampNum(bmiVal, 0, 200),
    weightToLose: clampNum(weightToLoseVal, 0, 500),
    weightChange: clampStr(data.weight_change, 100),
    struggleDuration: clampStr(data.struggle_duration, 100),
    currentSituation: clampStr(data.current_situation, 240),
    conditions: clampStringArray(data.conditions, 15, 150),
    reproductiveStatus: clampStr(data.reproductive_status, 120),
    contraindications: clampStringArray(data.contraindications, 15, 150),
    onMeds: clampStr(data.on_meds, 20),
    medsList: clampStr(data.meds_list, 1500),
    glpStatus: clampStr(data.glp_status, 160),
    currentMedName: clampStr(data.current_med_name, 160),
    currentDose: clampStr(data.current_dose, 80),
    medDuration: clampStr(data.med_duration, 80),
    lastDose: clampStr(data.last_dose, 80),
    glpExperience: clampStr(data.glp_experience, 500),
    commitLumina: clampStr(data.commit_lumina, 20),
    diet: clampStr(data.diet, 120),
    activity: clampStr(data.activity, 120),
    workedWithProfessional: clampStr(data.worked_with_professional, 20),
    priority: clampStr(data.priority, 80),
    lifestyleChange: clampStr(data.lifestyle_change, 120),
    budgetIntent: clampStr(data.budget_intent, 160),
    motivation: clampNum(data.motivation, 0, 5),
    goals: clampStringArray(data.goals, 15, 150),
    source: clampStr(data.source, 120),
    consentAdult: Boolean(data.consent_adult),
    consentResults: Boolean(data.consent_results),
    consentAccurate: Boolean(data.consent_accurate),
    consentMedical: Boolean(data.consent_medical),
    clinicalNotes: "",
    assignedDoctor: "",
    whatsappSent: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const docPath = `intake_submissions/${safeRefCode}`;
  try {
    await setDoc(doc(db, "intake_submissions", safeRefCode), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function checkIsAdmin(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (!uid) return false;
  if (
    emailVerified &&
    email &&
    BOOTSTRAP_ADMIN_EMAILS.some(
      (allowed) => allowed.toLowerCase() === email.toLowerCase()
    )
  ) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, "admins", uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchCMSCounts(): Promise<CMSCounts> {
  const colRef = collection(db, "intake_submissions");
  try {
    const [totalSnap, newSnap, eligibleSnap, readyNowSnap] = await Promise.all([
      getCountFromServer(colRef),
      getCountFromServer(query(colRef, where("status", "==", "new"))),
      getCountFromServer(query(colRef, where("outcome", "==", "eligible"))),
      getCountFromServer(
        query(colRef, where("startTiming", "==", "Right away — I'm ready to start now"))
      )
    ]);

    let avgBmi: number | null = null;
    try {
      const aggSnap = await getAggregateFromServer(
        query(colRef, where("bmi", ">", 0)),
        { avgBmi: average("bmi") }
      );
      const rawAvg = aggSnap.data().avgBmi;
      if (typeof rawAvg === "number" && Number.isFinite(rawAvg) && rawAvg > 0) {
        avgBmi = Number(rawAvg.toFixed(1));
      }
    } catch {
      avgBmi = null;
    }

    return {
      total: totalSnap.data().count,
      newCount: newSnap.data().count,
      eligibleCount: eligibleSnap.data().count,
      readyNowCount: readyNowSnap.data().count,
      avgBmi
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "intake_submissions");
  }
}

export async function fetchIntakeSubmissionsPage(options?: {
  status?: SubmissionStatus | "all";
  outcome?: SubmissionOutcome | "all";
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<{
  items: IntakeSubmissionRecord[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const pageSize = Math.min(50, Math.max(1, options?.pageSize ?? 50));
  const constraints: QueryConstraint[] = [];

  if (options?.status && options.status !== "all") {
    constraints.push(where("status", "==", options.status));
  }
  if (options?.outcome && options.outcome !== "all") {
    constraints.push(where("outcome", "==", options.outcome));
  }

  constraints.push(orderBy("createdAt", "desc"));
  constraints.push(orderBy(documentId(), "desc"));

  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize));

  try {
    const q = query(collection(db, "intake_submissions"), ...constraints);
    const snap = await getDocs(q);
    const items = snap.docs.map(mapSubmissionDoc);
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      items,
      lastDoc,
      hasMore: snap.docs.length === pageSize
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "intake_submissions");
  }
}

export async function updateIntakeSubmissionAdmin(
  submissionId: string,
  patch: {
    status?: SubmissionStatus;
    clinicalNotes?: string;
    assignedDoctor?: string;
    whatsappSent?: boolean;
  }
): Promise<void> {
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp()
  };

  if (patch.status !== undefined) {
    updatePayload.status = patch.status;
  }
  if (patch.clinicalNotes !== undefined) {
    updatePayload.clinicalNotes = clampStr(patch.clinicalNotes, 4000);
  }
  if (patch.assignedDoctor !== undefined) {
    updatePayload.assignedDoctor = clampStr(patch.assignedDoctor, 120);
  }
  if (patch.whatsappSent !== undefined) {
    updatePayload.whatsappSent = Boolean(patch.whatsappSent);
  }

  const path = `intake_submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, "intake_submissions", submissionId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteIntakeSubmissionAdmin(submissionId: string): Promise<void> {
  const path = `intake_submissions/${submissionId}`;
  try {
    const notesSnap = await getDocs(
      query(collection(db, "intake_submissions", submissionId, "notes"), limit(50))
    );
    await Promise.all(notesSnap.docs.map((noteDoc) => deleteDoc(noteDoc.ref)));
    await deleteDoc(doc(db, "intake_submissions", submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSubmissionNotes(
  submissionId: string
): Promise<ClinicalNoteRecord[]> {
  const path = `intake_submissions/${submissionId}/notes`;
  try {
    const q = query(
      collection(db, "intake_submissions", submissionId, "notes"),
      orderBy("createdAt", "desc"),
      orderBy(documentId(), "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        authorUid: String(data.authorUid ?? ""),
        authorEmail: String(data.authorEmail ?? ""),
        authorName: String(data.authorName ?? ""),
        text: String(data.text ?? ""),
        createdAtMs: timestampToMs(data.createdAt)
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addSubmissionNote(
  submissionId: string,
  note: {
    authorUid: string;
    authorEmail: string;
    authorName: string;
    text: string;
  }
): Promise<void> {
  const path = `intake_submissions/${submissionId}/notes`;
  const cleanText = clampStr(note.text, 2000);
  if (!cleanText) return;
  try {
    await addDoc(collection(db, "intake_submissions", submissionId, "notes"), {
      authorUid: note.authorUid,
      authorEmail: clampStr(note.authorEmail, 180),
      authorName: clampStr(note.authorName, 120),
      text: cleanText,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSubmissionNote(
  submissionId: string,
  noteId: string
): Promise<void> {
  const path = `intake_submissions/${submissionId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, "intake_submissions", submissionId, "notes", noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAdmins(): Promise<AdminUserRecord[]> {
  const path = "admins";
  try {
    const q = query(
      collection(db, "admins"),
      orderBy("createdAt", "desc"),
      orderBy(documentId(), "desc"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        email: String(data.email ?? ""),
        role: (data.role as AdminRole) || "coordinator",
        addedBy: String(data.addedBy ?? ""),
        createdAtMs: timestampToMs(data.createdAt)
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminUser(input: {
  uid: string;
  email: string;
  role: AdminRole;
  addedBy: string;
}): Promise<void> {
  const cleanUid = clampStr(input.uid, 128).replace(/[^a-zA-Z0-9_-]/g, "");
  const cleanEmail = clampStr(input.email, 180);
  if (!cleanUid || !cleanEmail) {
    throw new Error("Both User UID and Email are required.");
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, "admins", cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      role: input.role,
      addedBy: input.addedBy,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminUser(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, "admins", uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
