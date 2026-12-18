import { useEffect, useState, type ReactNode } from "react";
import {
  X,
  Copy,
  CheckCheck,
  ExternalLink,
  Trash2,
  Save,
  Send,
  ShieldCheck,
  AlertTriangle,
  User,
  Scale,
  HeartPulse,
  Pill,
  Activity,
  FileCheck2,
  MessageSquarePlus,
  Loader2,
  Mail
} from "lucide-react";
import type {
  ClinicalNoteRecord,
  IntakeSubmissionRecord,
  SubmissionStatus
} from "../../types/cms";
import { calculateAge, getBMICategory } from "../../utils/intakeHelpers";
import {
  addSubmissionNote,
  auth,
  deleteSubmissionNote,
  fetchSubmissionNotes
} from "../../lib/firebase";
import { sendIntakeReportFromCMS } from "../../lib/emailReport";
import {
  STATUS_OPTIONS,
  buildDoctorToPatientWhatsAppUrl,
  formatDateTime,
  formatStoredRecordSummary
} from "./cmsUtils";

interface SubmissionDetailDrawerProps {
  record: IntakeSubmissionRecord | null;
  currentAdmin: { uid: string; email: string; name: string };
  onClose: () => void;
  onSaveAdminFields: (
    submissionId: string,
    patch: {
      status: SubmissionStatus;
      assignedDoctor: string;
      clinicalNotes: string;
      whatsappSent: boolean;
    }
  ) => Promise<void>;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
}

export default function SubmissionDetailDrawer({
  record,
  currentAdmin,
  onClose,
  onSaveAdminFields,
  onDeleteSubmission
}: SubmissionDetailDrawerProps) {
  const [status, setStatus] = useState<SubmissionStatus>("new");
  const [assignedDoctor, setAssignedDoctor] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [whatsappSent, setWhatsappSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  const [notes, setNotes] = useState<ClinicalNoteRecord[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [newNoteText, setNewNoteText] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSentNotice, setEmailSentNotice] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    if (!record) return;
    setStatus(record.status);
    setAssignedDoctor(record.assignedDoctor);
    setClinicalNotes(record.clinicalNotes);
    setWhatsappSent(record.whatsappSent);
    setSavedNotice(false);
    setConfirmDelete(false);
    setNewNoteText("");
    setEmailSentNotice(false);
    setEmailError(null);

    let active = true;
    setLoadingNotes(true);
    fetchSubmissionNotes(record.id)
      .then((list) => {
        if (active) setNotes(list);
      })
      .finally(() => {
        if (active) setLoadingNotes(false);
      });

    return () => {
      active = false;
    };
  }, [record]);

  if (!record) return null;

  const age = calculateAge(record.dob);
  const bmiCat = getBMICategory(record.bmi || null);
  const patientWhatsAppUrl = buildDoctorToPatientWhatsAppUrl(record);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveAdminFields(record.id, {
        status,
        assignedDoctor,
        clinicalNotes,
        whatsappSent
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyFullRecord = async () => {
    try {
      await navigator.clipboard.writeText(formatStoredRecordSummary(record));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const handleAddNote = async () => {
    const trimmed = newNoteText.trim();
    if (!trimmed) return;
    setAddingNote(true);
    try {
      await addSubmissionNote(record.id, {
        authorUid: currentAdmin.uid,
        authorEmail: currentAdmin.email,
        authorName: currentAdmin.name,
        text: trimmed
      });
      setNewNoteText("");
      const updated = await fetchSubmissionNotes(record.id);
      setNotes(updated);
    } finally {
      setAddingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    await deleteSubmissionNote(record.id, noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const handleConfirmDeleteSubmission = async () => {
    setDeleting(true);
    try {
      await onDeleteSubmission(record.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const handleSendReportEmail = async () => {
    if (!record.email || emailSending) return;
    setEmailSending(true);
    setEmailError(null);
    setEmailSentNotice(false);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setEmailError("Your CMS session expired. Please sign in again.");
        return;
      }
      const res = await sendIntakeReportFromCMS(record, idToken);
      if (res.ok) {
        setEmailSentNotice(true);
        setTimeout(() => setEmailSentNotice(false), 3500);
      } else {
        setEmailError(res.error || "Could not send report email.");
      }
    } finally {
      setEmailSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cms-drawer-title"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[2px]"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-zinc-200 shadow-2xl flex flex-col">
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-zinc-200 px-5 sm:px-7 py-4 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-bold text-[#330e53] bg-[#faf7fc] border border-[#330e53]/15 px-2.5 py-0.5 rounded-md">
                {record.refCode}
              </span>
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                  record.outcome === "eligible"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                }`}
              >
                {record.outcome === "eligible"
                  ? "Eligible"
                  : `Disqualified${record.disqualifierReason ? ` · ${record.disqualifierReason}` : ""}`}
              </span>
            </div>
            <h2
              id="cms-drawer-title"
              className="text-lg sm:text-xl font-extrabold text-zinc-950 truncate"
            >
              {record.name || "Pre-Contact Screening"}
            </h2>
            <p className="text-xs text-zinc-500">
              Submitted {formatDateTime(record.createdAtMs)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyFullRecord}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              {copied ? (
                <>
                  <CheckCheck className="w-3.5 h-3.5 text-[#330e53]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Copy Dossier</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dossier"
              className="w-9 h-9 rounded-xl border border-zinc-200 flex items-center justify-center text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-7 space-y-6 flex-1">
          {/* Workflow & Triage Card */}
          <section className="rounded-2xl border border-[#330e53]/20 bg-[#faf7fc] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#330e53]">
                Clinical Review &amp; Triage
              </h3>
              <div className="flex items-center gap-2 flex-wrap">
                {record.email && (
                  <button
                    type="button"
                    disabled={emailSending}
                    onClick={handleSendReportEmail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-[#330e53] bg-white border border-[#330e53]/25 hover:bg-[#f2eaf9] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {emailSending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : emailSentNotice ? (
                      <CheckCheck className="w-3.5 h-3.5" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {emailSending
                        ? "Sending..."
                        : emailSentNotice
                        ? "Report Emailed"
                        : "Email Intake Report"}
                    </span>
                  </button>
                )}
                {patientWhatsAppUrl && (
                  <a
                    href={patientWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setWhatsappSent(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-[#25D366] hover:bg-[#1fb355] transition-colors"
                  >
                    <span>Message Patient on WhatsApp</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            {emailError && (
              <p className="text-xs font-semibold text-rose-600">{emailError}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="cms-record-status"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Workflow Status
                </label>
                <select
                  id="cms-record-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SubmissionStatus)}
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm font-medium text-zinc-900 focus:outline-none focus:border-[#330e53]"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cms-assigned-doctor"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Assigned Clinician / Coordinator
                </label>
                <input
                  id="cms-assigned-doctor"
                  type="text"
                  value={assignedDoctor}
                  onChange={(e) => setAssignedDoctor(e.target.value)}
                  placeholder="e.g. Dr. Adaeze / Nurse Tolu"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cms-clinical-summary-notes"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Internal Clinical Summary
              </label>
              <textarea
                id="cms-clinical-summary-notes"
                rows={3}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Summarize dosing recommendation, follow-up plan, or red flags..."
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53] resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappSent}
                  onChange={(e) => setWhatsappSent(e.target.checked)}
                  className="w-4 h-4 accent-[#330e53] rounded"
                />
                <span>WhatsApp follow-up initiated</span>
              </label>

              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#330e53] hover:bg-[#43146d] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : savedNotice ? (
                  <CheckCheck className="w-3.5 h-3.5" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{savedNotice ? "Saved" : "Save Triage Update"}</span>
              </button>
            </div>
          </section>

          {/* 1. Personal & Contact */}
          <DetailSection title="Personal & Contact Details" icon={User}>
            <DetailGrid>
              <DetailItem label="Full Name" value={record.name || "—"} />
              <DetailItem
                label="Date of Birth"
                value={
                  record.dob
                    ? `${record.dob}${age !== null ? ` (${age} yrs)` : ""}`
                    : "—"
                }
              />
              <DetailItem label="Gender" value={record.gender || "—"} />
              <DetailItem label="Email" value={record.email || "—"} mono />
              <DetailItem label="WhatsApp Number" value={record.phone || "—"} mono />
              <DetailItem label="Delivery State" value={record.state || "—"} />
              <DetailItem
                label="When to Start"
                value={record.startTiming || "—"}
                span2
              />
            </DetailGrid>
          </DetailSection>

          {/* 2. Body Measurements & Weight History */}
          <DetailSection title="Body Metrics & Weight History" icon={Scale}>
            <DetailGrid>
              <DetailItem
                label="BMI"
                value={record.bmi ? `${record.bmi} (${bmiCat.label})` : "—"}
                mono
                highlight
              />
              <DetailItem
                label="Height"
                value={record.height ? `${record.height} cm` : "—"}
                mono
              />
              <DetailItem
                label="Current Weight"
                value={record.weight ? `${record.weight} kg` : "—"}
                mono
              />
              <DetailItem
                label="Goal Weight"
                value={record.goalWeight ? `${record.goalWeight} kg` : "—"}
                mono
              />
              <DetailItem
                label="Weight To Lose"
                value={`${record.weightToLose} kg`}
                mono
              />
              <DetailItem
                label="12-Month Weight Trend"
                value={record.weightChange || "—"}
              />
              <DetailItem
                label="Struggle Duration"
                value={record.struggleDuration || "—"}
              />
              <DetailItem
                label="Current Situation"
                value={record.currentSituation || "—"}
                span2
              />
            </DetailGrid>
          </DetailSection>

          {/* 3. Health & Safety Screening */}
          <DetailSection title="Health & Safety Screening" icon={HeartPulse}>
            <div className="space-y-3">
              <TagGroup label="Health Conditions" items={record.conditions} />
              <DetailItem
                label="Reproductive Status"
                value={record.reproductiveStatus || "—"}
              />
              <TagGroup
                label="Contraindications Screened"
                items={record.contraindications}
                alert={record.outcome === "disqualified"}
              />
            </div>
          </DetailSection>

          {/* 4. Medications & GLP-1 History */}
          <DetailSection title="Medications & GLP-1 History" icon={Pill}>
            <DetailGrid>
              <DetailItem label="On Other Meds?" value={record.onMeds || "—"} />
              <DetailItem
                label="Medications List"
                value={record.medsList || "None reported"}
              />
              <DetailItem
                label="GLP-1 History"
                value={record.glpStatus || "—"}
                span2
              />
              <DetailItem
                label="Medication Name"
                value={record.currentMedName || "—"}
              />
              <DetailItem
                label="Current / Last Dose"
                value={record.currentDose || "—"}
              />
              <DetailItem
                label="Usage Duration"
                value={record.medDuration || "—"}
              />
              <DetailItem label="Last Dose Timing" value={record.lastDose || "—"} />
              <DetailItem
                label="Commit to 3+ Months"
                value={record.commitLumina || "—"}
              />
              <DetailItem
                label="Experience With Medication"
                value={record.glpExperience || "—"}
                span2
              />
            </DetailGrid>
          </DetailSection>

          {/* 5. Lifestyle, Preferences & Goals */}
          <DetailSection title="Lifestyle, Preferences & Goals" icon={Activity}>
            <div className="space-y-3">
              <DetailGrid>
                <DetailItem label="Diet Pattern" value={record.diet || "—"} />
                <DetailItem label="Activity Level" value={record.activity || "—"} />
                <DetailItem
                  label="Prior Professional Support"
                  value={record.workedWithProfessional || "—"}
                />
                <DetailItem label="Top Priority" value={record.priority || "—"} />
                <DetailItem
                  label="Lifestyle Openness"
                  value={record.lifestyleChange || "—"}
                />
                <DetailItem
                  label="Budget / Readiness"
                  value={record.budgetIntent || "—"}
                />
                <DetailItem
                  label="Motivation Score"
                  value={record.motivation ? `${record.motivation} / 5` : "—"}
                  mono
                />
                <DetailItem label="Referral Source" value={record.source || "—"} />
              </DetailGrid>
              <TagGroup label="Selected Health Goals" items={record.goals} />
            </div>
          </DetailSection>

          {/* 6. Consents & Audit Trail */}
          <DetailSection title="Clinical Consents & Metadata" icon={FileCheck2}>
            <DetailGrid>
              <DetailItem
                label="18+ Adult Confirmed"
                value={record.consentAdult ? "Yes" : "No"}
              />
              <DetailItem
                label="Individual Results Vary"
                value={record.consentResults ? "Yes" : "No"}
              />
              <DetailItem
                label="Medical Accuracy Attested"
                value={record.consentAccurate ? "Yes" : "No"}
              />
              <DetailItem
                label="Guidance Disclaimer"
                value={record.consentMedical ? "Yes" : "No"}
              />
              <DetailItem
                label="Created At"
                value={formatDateTime(record.createdAtMs)}
                mono
              />
              <DetailItem
                label="Last Updated"
                value={formatDateTime(record.updatedAtMs)}
                mono
              />
            </DetailGrid>
          </DetailSection>

          {/* 7. Timestamped Care Team Notes Log */}
          <DetailSection title="Timestamped Care Team Notes" icon={MessageSquarePlus}>
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddNote();
                    }
                  }}
                  placeholder="Add timestamped clinical note (e.g. Called patient, cleared for starter dose)..."
                  className="flex-1 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                />
                <button
                  type="button"
                  disabled={addingNote || !newNoteText.trim()}
                  onClick={handleAddNote}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#330e53] hover:bg-[#43146d] disabled:opacity-45 cursor-pointer shrink-0"
                >
                  {addingNote ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Log Note</span>
                </button>
              </div>

              {loadingNotes ? (
                <p className="text-xs text-zinc-400 py-2">Loading notes...</p>
              ) : notes.length === 0 ? (
                <p className="text-xs text-zinc-400 py-2">
                  No timestamped notes logged yet for this assessment.
                </p>
              ) : (
                <div className="space-y-2">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-zinc-200 bg-[#fafafb] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500 flex-wrap">
                          <span className="font-semibold text-zinc-800">
                            {n.authorName || n.authorEmail}
                          </span>
                          <span>·</span>
                          <span className="font-mono">
                            {formatDateTime(n.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-zinc-800 leading-relaxed">
                          {n.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteNote(n.id)}
                        aria-label="Delete note"
                        className="p-1.5 text-zinc-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </DetailSection>

          {/* Danger Zone: Delete Assessment */}
          <div className="pt-2 border-t border-zinc-200">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Assessment Record</span>
              </button>
            ) : (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2 text-xs text-rose-800 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Permanently delete {record.refCode} and all its notes?</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-700 bg-white border border-zinc-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleConfirmDeleteSubmission}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    {deleting ? "Deleting..." : "Confirm Delete"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function DetailSection({
  title,
  icon: Icon,
  children
}: {
  title: string;
  icon: typeof ShieldCheck;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center gap-2 border-b border-zinc-100 pb-2.5">
        <Icon className="w-4 h-4 text-[#330e53]" />
        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-800">
          {title}
        </h3>
      </div>
      {children}
    </section>
  );
}

function DetailGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>;
}

function DetailItem({
  label,
  value,
  mono = false,
  highlight = false,
  span2 = false
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
  span2?: boolean;
}) {
  return (
    <div className={span2 ? "sm:col-span-2" : undefined}>
      <p className="text-[11px] font-medium text-zinc-500">{label}</p>
      <p
        className={`text-sm mt-0.5 break-words ${
          mono ? "font-mono tabular-nums" : ""
        } ${
          highlight ? "font-bold text-[#330e53]" : "font-semibold text-zinc-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function TagGroup({
  label,
  items,
  alert = false
}: {
  label: string;
  items: string[];
  alert?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-zinc-500">{label}</p>
      {items.length === 0 ? (
        <p className="text-xs text-zinc-400">None reported</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <span
              key={item}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                alert && item !== "None of the above"
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : "bg-[#faf7fc] text-[#330e53] border-[#330e53]/15"
              }`}
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
