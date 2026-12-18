import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  CheckCheck,
  RotateCcw,
  X,
  ShieldCheck,
  AlertTriangle,
  Scale,
  HeartPulse,
  Flame,
  Brain,
  Moon,
  Zap,
  Clock,
  MapPin,
  Lock,
  ExternalLink,
  Activity,
  CalendarClock,
  Compass,
  Mail
} from "lucide-react";
import { BRAND_CONFIG } from "../../config";
import { DisqualifierReason, IntakeFormData, QuizStepId } from "../../types/intake";
import {
  NIGERIAN_STATES,
  REPRODUCTIVE_DISQUALIFIERS,
  CONTRAINDICATION_DISQUALIFIER_MAP,
  DISQUALIFIER_CONTENT,
  generateRefCode,
  calculateBMI,
  getBMICategory,
  calculateAge,
  getEstimatedWeeks,
  formatIntakeWhatsAppMessage
} from "../../utils/intakeHelpers";
import { saveIntakeSubmission } from "../../lib/firebase";
import { sendIntakeReportFromQuiz } from "../../lib/emailReport";
import InteractiveMetricSlider from "./InteractiveMetricSlider";

interface IntakeQuizProps {
  onClose: () => void;
}

const ORDERED_STEPS: QuizStepId[] = [
  "goals",
  "struggle_duration",
  "current_situation",
  "body_metrics",
  "weight_change",
  "conditions",
  "reproductive_gate",
  "contraindications_gate",
  "current_meds",
  "glp1_history",
  "lifestyle",
  "personalise",
  "commitment",
  "contact_consents",
  "start_timing",
  "analyzing",
  "done"
];

const TOTAL_QUESTION_STEPS = 15;

const STEP_NUMBER_MAP: Partial<Record<QuizStepId, number>> = {
  goals: 1,
  struggle_duration: 2,
  current_situation: 3,
  body_metrics: 4,
  weight_change: 5,
  conditions: 6,
  reproductive_gate: 7,
  contraindications_gate: 8,
  current_meds: 9,
  glp1_history: 10,
  lifestyle: 11,
  personalise: 12,
  commitment: 13,
  contact_consents: 14,
  start_timing: 15
};

const CHAPTERS = [
  { id: 1, label: "Goals & History", minStep: 1, maxStep: 5 },
  { id: 2, label: "Safety Check", minStep: 6, maxStep: 10 },
  { id: 3, label: "Lifestyle & Fit", minStep: 11, maxStep: 13 },
  { id: 4, label: "Finish & Plan", minStep: 14, maxStep: 15 }
];

function createInitialData(): IntakeFormData {
  return {
    ref_code: generateRefCode(),
    goals: [],
    struggle_duration: "",
    current_situation: "",
    height: 165,
    weight: 92,
    goal_weight: 72,
    weight_change: "",
    conditions: [],
    reproductive_status: "",
    contraindications: [],
    on_meds: "",
    meds_list: "",
    glp_status: "",
    current_med_name: "",
    current_dose: "",
    med_duration: "",
    last_dose: "",
    glp_experience: "",
    commit_lumina: "",
    diet: "",
    activity: "",
    worked_with_professional: "",
    priority: "",
    lifestyle_change: "",
    budget_intent: "",
    motivation: 0,
    source: "",
    name: "",
    dob: "",
    gender: "",
    email: "",
    phone: "",
    state: "",
    consent_adult: false,
    consent_results: false,
    consent_accurate: false,
    consent_medical: false,
    start_timing: ""
  };
}

const GOAL_OPTIONS = [
  { label: "Lose weight", icon: Scale },
  { label: "Maintain muscle", icon: Flame },
  { label: "Balance hormones", icon: HeartPulse },
  { label: "Improve focus", icon: Brain },
  { label: "Better sleep", icon: Moon },
  { label: "More energy", icon: Zap },
  { label: "Longevity", icon: Clock }
];

const MOTIVATION_LABELS: Record<number, string> = {
  1: "Just exploring options",
  2: "Thinking about starting soon",
  3: "Ready for guided support",
  4: "Motivated and ready to start",
  5: "Fully committed to transforming"
};

const QUICK_MED_CHIPS = [
  "Tirzepatide / Mounjaro",
  "Semaglutide / Ozempic",
  "Wegovy",
  "Saxenda"
];

const QUICK_DOSE_CHIPS = [
  "2.5mg",
  "5mg",
  "7.5mg",
  "10mg",
  "0.25mg",
  "0.5mg",
  "1.0mg",
  "Not sure"
];

const QUICK_DURATION_CHIPS = [
  "Under 1 month",
  "1–3 months",
  "3–6 months",
  "6+ months"
];

const QUICK_EXPERIENCE_CHIPS = [
  "Great results, mild or no side effects",
  "Good weight loss, some nausea or fatigue",
  "Slow results or plateaued",
  "Stopped due to side effects",
  "Stopped due to cost or supply"
];

export default function IntakeQuiz({ onClose }: IntakeQuizProps) {
  const prefersReducedMotion = useReducedMotion();
  const [step, setStep] = useState<QuizStepId>("goals");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [data, setData] = useState<IntakeFormData>(() => createInitialData());
  const [disqualifier, setDisqualifier] = useState<DisqualifierReason | null>(null);
  const [disqualifiedFromStep, setDisqualifiedFromStep] = useState<QuizStepId | null>(null);
  const [showRestartConfirm, setShowRestartConfirm] = useState(false);
  const [analyzingStage, setAnalyzingStage] = useState(0);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [emailReportStatus, setEmailReportStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const savedRefCodesRef = useRef<Set<string>>(new Set());
  const emailedRefCodesRef = useRef<Set<string>>(new Set());

  const stepIndex = ORDERED_STEPS.indexOf(step);
  const currentStepNum = STEP_NUMBER_MAP[step] ?? 1;
  const progressPct = useMemo(() => {
    if (step === "done" || step === "analyzing") return 100;
    return Math.round((currentStepNum / TOTAL_QUESTION_STEPS) * 100);
  }, [step, currentStepNum]);

  const bmi = useMemo(
    () => calculateBMI(data.height, data.weight),
    [data.height, data.weight]
  );
  const bmiCategory = useMemo(() => getBMICategory(bmi), [bmi]);
  const weightToLose = Math.max(0, data.weight - data.goal_weight);
  const estimatedWeeks = useMemo(
    () => getEstimatedWeeks(data.weight, data.goal_weight),
    [data.weight, data.goal_weight]
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    setValidationError(null);
  }, [step, disqualifier, prefersReducedMotion]);

  // Persist completed assessment to Firestore during analyzing step
  useEffect(() => {
    if (step !== "analyzing") return;
    setAnalyzingStage(0);

    let activeRef = data.ref_code;
    let payloadData = data;
    if (savedRefCodesRef.current.has(activeRef)) {
      activeRef = generateRefCode();
      payloadData = { ...data, ref_code: activeRef };
      setData((prev) => ({ ...prev, ref_code: activeRef }));
    }

    savedRefCodesRef.current.add(activeRef);
    setSaveStatus("saving");
    saveIntakeSubmission(payloadData, "eligible")
      .then(() => setSaveStatus("saved"))
      .catch(() => setSaveStatus("error"))
      .finally(() => {
        if (payloadData.email.trim() && !emailedRefCodesRef.current.has(activeRef)) {
          emailedRefCodesRef.current.add(activeRef);
          setEmailReportStatus("sending");
          sendIntakeReportFromQuiz(payloadData, "eligible")
            .then((res) => setEmailReportStatus(res.ok ? "sent" : "error"))
            .catch(() => setEmailReportStatus("error"));
        }
      });

    const t1 = setTimeout(() => setAnalyzingStage(1), 700);
    const t2 = setTimeout(() => setAnalyzingStage(2), 1450);
    const t3 = setTimeout(() => {
      setDirection(1);
      setStep("done");
    }, 2250);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Persist disqualified screening records too so CMS captures every intake submission
  useEffect(() => {
    if (!disqualifier) return;
    let activeRef = data.ref_code;
    let payloadData = data;
    if (savedRefCodesRef.current.has(activeRef)) {
      activeRef = generateRefCode();
      payloadData = { ...data, ref_code: activeRef };
      setData((prev) => ({ ...prev, ref_code: activeRef }));
    }
    savedRefCodesRef.current.add(activeRef);
    saveIntakeSubmission(payloadData, "disqualified", disqualifier).catch(() => {
      // Non-blocking for user safety screen
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disqualifier]);

  const updateField = <K extends keyof IntakeFormData>(
    key: K,
    value: IntakeFormData[K]
  ) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const toggleMultiExclusive = (
    key: "goals" | "conditions" | "contraindications",
    option: string,
    exclusiveOptions: string[] = []
  ) => {
    setData((prev) => {
      const current = prev[key];
      const isSelected = current.includes(option);

      if (isSelected) {
        return { ...prev, [key]: current.filter((item) => item !== option) };
      }

      if (exclusiveOptions.includes(option)) {
        return { ...prev, [key]: [option] };
      }

      const filtered = current.filter((item) => !exclusiveOptions.includes(item));
      return { ...prev, [key]: [...filtered, option] };
    });
  };

  const goTo = (nextStep: QuizStepId, dir: 1 | -1 = 1) => {
    setDirection(dir);
    setStep(nextStep);
  };

  const goNext = () => {
    if (stepIndex < ORDERED_STEPS.length - 1) {
      goTo(ORDERED_STEPS[stepIndex + 1], 1);
    }
  };

  const goBack = () => {
    if (disqualifier && disqualifiedFromStep) {
      setDisqualifier(null);
      setStep(disqualifiedFromStep);
      setDisqualifiedFromStep(null);
      return;
    }
    if (stepIndex > 0) {
      goTo(ORDERED_STEPS[stepIndex - 1], -1);
    } else {
      onClose();
    }
  };

  const selectAndAdvance = <K extends keyof IntakeFormData>(
    key: K,
    value: IntakeFormData[K],
    nextStep: QuizStepId,
    checkDisqualifier?: () => DisqualifierReason | null
  ) => {
    updateField(key, value);
    setTimeout(() => {
      if (checkDisqualifier) {
        const reason = checkDisqualifier();
        if (reason) {
          setDisqualifiedFromStep(step);
          setDisqualifier(reason);
          return;
        }
      }
      goTo(nextStep, 1);
    }, 210);
  };

  const handleRestart = () => {
    setData(createInitialData());
    setDisqualifier(null);
    setDisqualifiedFromStep(null);
    setShowRestartConfirm(false);
    goTo("goals", -1);
  };

  const handleContactContinue = () => {
    if (!data.name.trim()) {
      setValidationError("Please enter your full name.");
      return;
    }
    if (!data.dob) {
      setValidationError("Please select your date of birth.");
      return;
    }
    const age = calculateAge(data.dob);
    if (age !== null && age < 18) {
      setDisqualifiedFromStep("contact_consents");
      setDisqualifier("underage");
      return;
    }
    if (!data.gender) {
      setValidationError("Please select your gender.");
      return;
    }
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim());
    if (!emailValid) {
      setValidationError("Please enter a valid email address.");
      return;
    }
    const digitsOnly = data.phone.replace(/\D/g, "");
    if (digitsOnly.length < 10) {
      setValidationError("Please enter a valid WhatsApp phone number.");
      return;
    }
    if (!data.state) {
      setValidationError("Please select your state for delivery.");
      return;
    }
    if (
      !data.consent_adult ||
      !data.consent_results ||
      !data.consent_accurate ||
      !data.consent_medical
    ) {
      setValidationError("Please confirm all four clinical acknowledgements.");
      return;
    }
    goTo("start_timing", 1);
  };

  const whatsappFormattedText = useMemo(() => formatIntakeWhatsAppMessage(data), [data]);
  const whatsappSubmitUrl = useMemo(
    () =>
      `https://wa.me/${BRAND_CONFIG.whatsappNumberFormatted}?text=${encodeURIComponent(
        whatsappFormattedText
      )}`,
    [whatsappFormattedText]
  );

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(whatsappFormattedText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const slideVariants = {
    enter: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 0 }
        : { opacity: 0, x: dir > 0 ? 32 : -32, scale: 0.985 },
    center: prefersReducedMotion
      ? { opacity: 1 }
      : { opacity: 1, x: 0, scale: 1 },
    exit: (dir: number) =>
      prefersReducedMotion
        ? { opacity: 0 }
        : { opacity: 0, x: dir > 0 ? -32 : 32, scale: 0.985 }
  };

  const firstName = data.name.trim().split(/\s+/)[0] || "there";

  return (
    <div
      id="lumina-intake-quiz-studio"
      className="min-h-screen bg-[#f5f1fa] text-zinc-900 flex flex-col relative overflow-x-hidden"
      style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
    >
      {/* Atmospheric Royal Plum Silk Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none overflow-hidden"
      >
        <div className="absolute -top-40 right-[-10%] w-[620px] h-[620px] rounded-full bg-[#330e53]/[0.07] blur-[130px]" />
        <div className="absolute top-1/2 -left-32 w-[460px] h-[460px] rounded-full bg-[#521884]/[0.06] blur-[120px]" />
      </div>

      {/* Signature Royal Purple Top Studio Header */}
      <header className="sticky top-0 z-40 bg-[#330e53] border-b border-[#4a1677] text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            {step !== "analyzing" && (
              <button
                type="button"
                onClick={goBack}
                aria-label={
                  stepIndex === 0 && !disqualifier
                    ? "Return to website"
                    : "Previous question"
                }
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-all cursor-pointer active:scale-95"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {stepIndex === 0 && !disqualifier ? "Exit" : "Back"}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 text-left cursor-pointer group"
            >
              <img
                src={BRAND_CONFIG.logoUrl}
                alt="Lumina Wellness"
                className="h-10 w-auto object-contain"
                referrerPolicy="no-referrer"
              />
            </button>
          </div>

          {step !== "analyzing" && step !== "done" && !disqualifier && (
            <div className="flex items-center gap-2 text-xs text-purple-200 font-mono tabular-nums">
              <span>
                Step {currentStepNum}/{TOTAL_QUESTION_STEPS}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-white">{progressPct}%</span>
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {stepIndex > 0 && step !== "analyzing" && (
              <button
                type="button"
                onClick={() => setShowRestartConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-purple-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Restart</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close assessment and return to Lumina website"
              className="w-9 h-9 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Continuous Progress Bar */}
        {!disqualifier && (
          <div
            role="progressbar"
            aria-label="Clinical assessment progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            className="h-[3px] w-full bg-[#23083b] overflow-hidden"
          >
            <motion.div
              className="h-full bg-gradient-to-r from-purple-300 via-fuchsia-200 to-white origin-left"
              initial={false}
              animate={{ scaleX: progressPct / 100 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        )}
      </header>

      {/* Main Quiz Canvas */}
      <main className="flex-1 flex flex-col items-center justify-start sm:justify-center px-4 sm:px-6 py-7 sm:py-10 relative z-10">
        <div className="w-full max-w-2xl space-y-5">
          {/* 4-Chapter Editorial Progress Track */}
          {!disqualifier && step !== "analyzing" && step !== "done" && (
            <div className="grid grid-cols-4 gap-2 px-1">
              {CHAPTERS.map((ch) => {
                const isActive =
                  currentStepNum >= ch.minStep && currentStepNum <= ch.maxStep;
                const isDone = currentStepNum > ch.maxStep;
                return (
                  <div key={ch.id} className="space-y-1.5">
                    <div
                      className={`h-1 rounded-full transition-colors duration-300 ${
                        isDone
                          ? "bg-[#330e53]"
                          : isActive
                          ? "bg-[#521884]"
                          : "bg-[#330e53]/15"
                      }`}
                    />
                    <p
                      className={`text-[11px] font-medium truncate transition-colors ${
                        isActive
                          ? "text-[#330e53] font-bold"
                          : isDone
                          ? "text-zinc-700"
                          : "text-zinc-400"
                      }`}
                    >
                      0{ch.id}. {ch.label}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Disqualifier / Safety Hold Screen */}
          {disqualifier ? (
            <motion.div
              key={`dq-${disqualifier}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white border border-[#330e53]/15 rounded-[2rem] p-7 sm:p-11 shadow-[0_24px_70px_rgba(51,14,83,0.08)] text-center space-y-5"
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#faf7fc] border border-[#330e53]/15 flex items-center justify-center text-[#330e53]">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-mono text-[#330e53] font-semibold">
                  {DISQUALIFIER_CONTENT[disqualifier].subtitle}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 tracking-tight text-balance">
                  {DISQUALIFIER_CONTENT[disqualifier].title}
                </h1>
              </div>

              <p className="text-sm sm:text-base text-zinc-600 leading-relaxed max-w-md mx-auto">
                {DISQUALIFIER_CONTENT[disqualifier].message}
              </p>

              <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full text-xs font-bold text-white bg-[#330e53] hover:bg-[#43146d] transition-all cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Go Back &amp; Edit Answer</span>
                </button>
                {DISQUALIFIER_CONTENT[disqualifier].allowConsult && (
                  <a
                    href={BRAND_CONFIG.whatsappConsultUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full text-xs font-semibold text-zinc-800 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-all"
                  >
                    <span>Ask a Question on WhatsApp</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-full text-xs font-semibold text-zinc-600 hover:text-zinc-950 border border-zinc-200 hover:bg-zinc-50 transition-all cursor-pointer"
                >
                  Return to Lumina
                </button>
              </div>
            </motion.div>
          ) : (
            <div className="bg-white border border-[#330e53]/12 rounded-[2rem] p-6 sm:p-10 shadow-[0_24px_70px_rgba(51,14,83,0.08)]">
              <AnimatePresence mode="wait" custom={direction}>
                <motion.div
                  key={step}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                >
                  {/* STEP 1: GOALS */}
                  {step === "goals" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Lumina Clinical Intake · 2 min · Strictly Confidential"
                        titleLeading="What would you like to"
                        titleAccent="improve first?"
                        subtitle="Select everything you're aiming for so our clinical team can tailor your plan."
                      />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {GOAL_OPTIONS.map((item, idx) => {
                          const Icon = item.icon;
                          const selected = data.goals.includes(item.label);
                          return (
                            <motion.button
                              key={item.label}
                              type="button"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.035, duration: 0.25 }}
                              whileTap={{ scale: 0.985 }}
                              onClick={() => toggleMultiExclusive("goals", item.label)}
                              className={`flex items-center justify-between gap-3 p-4 rounded-2xl border text-left transition-all cursor-pointer min-h-[58px] hover:-translate-y-0.5 ${
                                selected
                                  ? "bg-[#faf7fc] border-[#330e53] shadow-[0_8px_24px_rgba(51,14,83,0.10)]"
                                  : "bg-white border-zinc-200 hover:border-[#330e53]/40"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                                    selected
                                      ? "bg-[#330e53] text-white"
                                      : "bg-[#faf7fc] text-[#330e53]"
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="text-sm font-semibold text-zinc-900">
                                  {item.label}
                                </span>
                              </div>
                              <SelectionCheck checked={selected} square />
                            </motion.button>
                          );
                        })}
                      </div>

                      <StepFooter
                        canContinue={data.goals.length > 0}
                        onContinue={goNext}
                        hint="Select one or more goals to begin"
                      />
                    </div>
                  )}

                  {/* STEP 2: WEIGHT HISTORY DURATION (INTUITIVE) */}
                  {step === "struggle_duration" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Weight History · Step 2 of 15"
                        titleLeading="How long have you been working on"
                        titleAccent="your weight?"
                        subtitle="Every body responds differently — knowing how long this has been on your mind guides our pacing."
                      />

                      <div className="space-y-3">
                        {[
                          {
                            badge: "< 6M",
                            value: "Less than 6 months",
                            sub: "A recent change — looking to build healthy momentum early"
                          },
                          {
                            badge: "6M – 2Y",
                            value: "6 months to 2 years",
                            sub: "Tried diets or workouts on and off without lasting consistency"
                          },
                          {
                            badge: "2Y+",
                            value: "More than 2 years",
                            sub: "Long-term struggle with stubborn weight, cravings, or plateaus"
                          }
                        ].map((opt, idx) => (
                          <SingleOptionCard
                            key={opt.value}
                            index={idx}
                            badge={opt.badge}
                            label={opt.value}
                            description={opt.sub}
                            selected={data.struggle_duration === opt.value}
                            onSelect={() =>
                              selectAndAdvance(
                                "struggle_duration",
                                opt.value,
                                "current_situation"
                              )
                            }
                          />
                        ))}
                      </div>

                      <AutoAdvanceCue
                        canContinue={Boolean(data.struggle_duration)}
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 3: CURRENT SITUATION (INTUITIVE) */}
                  {step === "current_situation" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Your Starting Point · Step 3 of 15"
                        titleLeading="Where are you right now in"
                        titleAccent="your journey?"
                        subtitle="Choose the statement that best reflects how you feel today."
                      />

                      <div className="space-y-3">
                        {[
                          {
                            badge: "A",
                            value:
                              "I've tried diets and exercise but nothing has worked long-term",
                            sub: "Weight comes right back once strict routines end"
                          },
                          {
                            badge: "B",
                            value:
                              "I've heard about medical weight management and want to learn more",
                            sub: "Curious how Tirzepatide / GLP-1 treatments actually work"
                          },
                          {
                            badge: "C",
                            value: "I'm ready to start a programme with proper support",
                            sub: "I want guided dosing and direct check-ins from a team"
                          },
                          {
                            badge: "D",
                            value: "I'm just researching my options",
                            sub: "Comparing plans and gathering clear facts first"
                          }
                        ].map((opt, idx) => (
                          <SingleOptionCard
                            key={opt.value}
                            index={idx}
                            badge={opt.badge}
                            label={opt.value}
                            description={opt.sub}
                            selected={data.current_situation === opt.value}
                            onSelect={() =>
                              selectAndAdvance(
                                "current_situation",
                                opt.value,
                                "body_metrics"
                              )
                            }
                          />
                        ))}
                      </div>

                      <AutoAdvanceCue
                        canContinue={Boolean(data.current_situation)}
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 4: BODY METRICS + LIVE BMI VISUALIZER */}
                  {step === "body_metrics" && (
                    <div className="space-y-5">
                      <StepHeader
                        meta="Body & Goals · Step 4 of 15"
                        titleLeading="Your measurements &"
                        titleAccent="target goal"
                        subtitle="Drag each ruler slider or tap a number to enter your exact height and weight."
                      />

                      <div className="space-y-3.5">
                        <InteractiveMetricSlider
                          id="intake-height-slider"
                          label="Height"
                          unit="cm"
                          value={data.height}
                          min={135}
                          max={210}
                          onChange={(v) => updateField("height", v)}
                        />

                        <InteractiveMetricSlider
                          id="intake-weight-slider"
                          label="Current Weight"
                          unit="kg"
                          value={data.weight}
                          min={45}
                          max={190}
                          onChange={(v) => updateField("weight", v)}
                        />

                        <InteractiveMetricSlider
                          id="intake-goal-weight-slider"
                          label="Goal Weight"
                          unit="kg"
                          value={data.goal_weight}
                          min={40}
                          max={150}
                          onChange={(v) => updateField("goal_weight", v)}
                        />
                      </div>

                      {/* Live BMI & Transformation Readout */}
                      <motion.div
                        layout
                        className="bg-[#faf7fc] border border-[#330e53]/18 rounded-2xl p-4 sm:p-5 grid grid-cols-3 gap-3 text-center"
                      >
                        <div>
                          <p className="text-[11px] font-medium text-zinc-500">
                            Current BMI
                          </p>
                          <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#330e53] mt-0.5">
                            {bmi ?? "—"}
                          </p>
                          <p className="text-[11px] font-semibold text-zinc-700 mt-0.5">
                            {bmiCategory.label}
                          </p>
                        </div>

                        <div className="border-x border-[#330e53]/12 px-2">
                          <p className="text-[11px] font-medium text-zinc-500">
                            Target Change
                          </p>
                          <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-950 mt-0.5">
                            {weightToLose > 0 ? `-${weightToLose} kg` : "0 kg"}
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-0.5">To goal weight</p>
                        </div>

                        <div>
                          <p className="text-[11px] font-medium text-zinc-500">
                            Typical Pace
                          </p>
                          <p className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-950 mt-0.5">
                            ~{estimatedWeeks} wks
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-0.5">
                            Steady clinical pace
                          </p>
                        </div>
                      </motion.div>

                      <StepFooter
                        canContinue={Boolean(
                          data.height && data.weight && data.goal_weight
                        )}
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 5: WEIGHT CHANGE PAST YEAR */}
                  {step === "weight_change" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Recent Trend · Step 5 of 15"
                        titleLeading="How has your weight shifted over the"
                        titleAccent="past 12 months?"
                        subtitle="Understanding recent trends helps us gauge metabolic baseline."
                      />

                      <div className="space-y-3">
                        {[
                          { badge: "↑↑", label: "Gained a significant amount" },
                          { badge: "↑", label: "Gained a little" },
                          { badge: "→", label: "Stayed about the same" },
                          { badge: "↓", label: "Lost a little" },
                          { badge: "↓↓", label: "Lost a significant amount" }
                        ].map((opt, idx) => (
                          <SingleOptionCard
                            key={opt.label}
                            index={idx}
                            badge={opt.badge}
                            label={opt.label}
                            selected={data.weight_change === opt.label}
                            onSelect={() =>
                              selectAndAdvance("weight_change", opt.label, "conditions")
                            }
                          />
                        ))}
                      </div>

                      <AutoAdvanceCue
                        canContinue={Boolean(data.weight_change)}
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 6: HEALTH CONDITIONS */}
                  {step === "conditions" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Health Screening · Step 6 of 15"
                        titleLeading="Do you have any of these"
                        titleAccent="health conditions?"
                        subtitle="Your safety comes first. Select all that apply — everything stays strictly private."
                      />

                      <div className="space-y-2.5">
                        {[
                          "High blood pressure",
                          "Type 2 diabetes or prediabetes",
                          "PCOS",
                          "High cholesterol",
                          "None of the above",
                          "Prefer not to say"
                        ].map((opt, idx) => {
                          const selected = data.conditions.includes(opt);
                          return (
                            <MultiOptionCard
                              key={opt}
                              index={idx}
                              label={opt}
                              selected={selected}
                              onToggle={() =>
                                toggleMultiExclusive("conditions", opt, [
                                  "None of the above",
                                  "Prefer not to say"
                                ])
                              }
                            />
                          );
                        })}
                      </div>

                      <StepFooter
                        canContinue={data.conditions.length > 0}
                        onContinue={goNext}
                        onBack={goBack}
                        hint="Select at least one option"
                      />
                    </div>
                  )}

                  {/* STEP 7: REPRODUCTIVE GATE */}
                  {step === "reproductive_gate" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Safety Screening · Step 7 of 15"
                        titleLeading="Do any of these apply to you"
                        titleAccent="right now?"
                        subtitle="GLP-1 treatments cannot be used safely during pregnancy or while breastfeeding."
                      />

                      <div className="space-y-3">
                        {[
                          ...REPRODUCTIVE_DISQUALIFIERS.map((label, i) => ({
                            badge: i === 0 ? "!" : "!",
                            label,
                            safetyNote: true
                          })),
                          { badge: "✓", label: "None of the above", safetyNote: false }
                        ].map((opt, idx) => (
                          <SingleOptionCard
                            key={opt.label}
                            index={idx}
                            badge={opt.badge}
                            label={opt.label}
                            selected={data.reproductive_status === opt.label}
                            safetyTag={opt.safetyNote ? "Safety restriction" : undefined}
                            onSelect={() =>
                              selectAndAdvance(
                                "reproductive_status",
                                opt.label,
                                "contraindications_gate",
                                () =>
                                  REPRODUCTIVE_DISQUALIFIERS.includes(opt.label)
                                    ? "reproductive"
                                    : null
                              )
                            }
                          />
                        ))}
                      </div>

                      <AutoAdvanceCue
                        canContinue={Boolean(data.reproductive_status)}
                        onContinue={() => {
                          if (
                            REPRODUCTIVE_DISQUALIFIERS.includes(data.reproductive_status)
                          ) {
                            setDisqualifiedFromStep("reproductive_gate");
                            setDisqualifier("reproductive");
                          } else {
                            goNext();
                          }
                        }}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 8: CONTRAINDICATIONS GATE */}
                  {step === "contraindications_gate" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Safety Screening · Step 8 of 15"
                        titleLeading="Have you ever been diagnosed with"
                        titleAccent="any of these?"
                        subtitle="These checks protect you from serious GLP-1 contraindications."
                      />

                      <div className="space-y-2.5">
                        {[
                          ...Object.keys(CONTRAINDICATION_DISQUALIFIER_MAP),
                          "Eating disorder (history of)",
                          "None of the above"
                        ].map((opt, idx) => {
                          const selected = data.contraindications.includes(opt);
                          return (
                            <MultiOptionCard
                              key={opt}
                              index={idx}
                              label={opt}
                              selected={selected}
                              onToggle={() =>
                                toggleMultiExclusive("contraindications", opt, [
                                  "None of the above"
                                ])
                              }
                            />
                          );
                        })}
                      </div>

                      <StepFooter
                        canContinue={data.contraindications.length > 0}
                        onContinue={() => {
                          for (const [cond, reason] of Object.entries(
                            CONTRAINDICATION_DISQUALIFIER_MAP
                          )) {
                            if (data.contraindications.includes(cond)) {
                              setDisqualifiedFromStep("contraindications_gate");
                              setDisqualifier(reason);
                              return;
                            }
                          }
                          goNext();
                        }}
                        onBack={goBack}
                        hint="Select all that apply"
                      />
                    </div>
                  )}

                  {/* STEP 9: CURRENT MEDICATIONS */}
                  {step === "current_meds" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Medication Safety · Step 9 of 15"
                        titleLeading="Are you currently taking any"
                        titleAccent="medications?"
                        subtitle="Checking for interactions helps our team keep your starter protocol safe."
                      />

                      <div className="grid grid-cols-2 gap-3">
                        {["Yes", "No"].map((opt, idx) => {
                          const selected = data.on_meds === opt;
                          return (
                            <motion.button
                              key={opt}
                              type="button"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.05 }}
                              whileTap={{ scale: 0.985 }}
                              onClick={() => {
                                updateField("on_meds", opt);
                                if (opt === "No") {
                                  updateField("meds_list", "");
                                  setTimeout(() => goTo("glp1_history", 1), 210);
                                }
                              }}
                              className={`p-5 rounded-2xl border text-center font-bold text-sm transition-all cursor-pointer min-h-[60px] hover:-translate-y-0.5 ${
                                selected
                                  ? "bg-[#faf7fc] border-[#330e53] text-[#330e53] shadow-[0_8px_24px_rgba(51,14,83,0.10)]"
                                  : "bg-white border-zinc-200 text-zinc-900 hover:border-[#330e53]/40"
                              }`}
                            >
                              {opt}
                            </motion.button>
                          );
                        })}
                      </div>

                      <AnimatePresence>
                        {data.on_meds === "Yes" && (
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.2 }}
                            className="bg-[#faf7fc] border border-[#330e53]/20 rounded-2xl p-4 sm:p-5 space-y-2.5"
                          >
                            <label
                              htmlFor="meds-list-textarea"
                              className="block text-sm font-semibold text-zinc-900"
                            >
                              Please list your current medications or supplements
                            </label>
                            <textarea
                              id="meds-list-textarea"
                              rows={3}
                              value={data.meds_list}
                              onChange={(e) => updateField("meds_list", e.target.value)}
                              placeholder="e.g. Metformin 500mg, Lisinopril 10mg, Vitamin D..."
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53] focus:ring-2 focus:ring-[#330e53]/15 resize-none"
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <StepFooter
                        canContinue={
                          data.on_meds === "No" ||
                          (data.on_meds === "Yes" && data.meds_list.trim().length > 1)
                        }
                        onContinue={goNext}
                        onBack={goBack}
                        hint={
                          data.on_meds === "Yes"
                            ? "Enter your medication names to continue"
                            : "Tap Yes or No"
                        }
                      />
                    </div>
                  )}

                  {/* STEP 10: INTUITIVE GLP-1 / TREATMENT HISTORY */}
                  {step === "glp1_history" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Treatment History · Step 10 of 15"
                        titleLeading="Have you used a GLP-1 pen or"
                        titleAccent="weight-loss injection before?"
                        subtitle="If you're switching or restarting, this tells us whether to begin at a starter dose or match your current level."
                      />

                      <div className="space-y-3">
                        {[
                          {
                            badge: "New",
                            value: "I'm new and want to get started",
                            sub: "Never used Tirzepatide, Mounjaro, Ozempic, or Semaglutide"
                          },
                          {
                            badge: "Active",
                            value: "I'm currently using a GLP-1 medication",
                            sub: "Using a pen/injection right now and want to continue with Lumina"
                          },
                          {
                            badge: "Past",
                            value: "I've used a weight-loss medication recently",
                            sub: "Used one previously and want guidance on restarting safely"
                          }
                        ].map((opt, idx) => (
                          <SingleOptionCard
                            key={opt.value}
                            index={idx}
                            badge={opt.badge}
                            label={opt.value}
                            description={opt.sub}
                            selected={data.glp_status === opt.value}
                            onSelect={() => {
                              updateField("glp_status", opt.value);
                              if (opt.value === "I'm new and want to get started") {
                                setTimeout(() => goTo("lifestyle", 1), 210);
                              }
                            }}
                          />
                        ))}
                      </div>

                      <AnimatePresence>
                        {data.glp_status &&
                          data.glp_status !== "I'm new and want to get started" && (
                            <motion.div
                              initial={{ opacity: 0, y: 12 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -8 }}
                              transition={{ duration: 0.22 }}
                              className="bg-[#faf7fc] border border-[#330e53]/20 rounded-2xl p-5 space-y-5"
                            >
                              {/* Quick-tap Medication */}
                              <div className="space-y-2.5">
                                <p className="text-sm font-bold text-zinc-900">
                                  Which medication have you been using?
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {QUICK_MED_CHIPS.map((med) => (
                                    <button
                                      key={med}
                                      type="button"
                                      onClick={() => updateField("current_med_name", med)}
                                      className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                        data.current_med_name === med
                                          ? "bg-[#330e53] text-white border-[#330e53]"
                                          : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                      }`}
                                    >
                                      {med}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  value={data.current_med_name}
                                  onChange={(e) =>
                                    updateField("current_med_name", e.target.value)
                                  }
                                  placeholder="Or type another medication name..."
                                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                                />
                              </div>

                              {/* Quick-tap Dose */}
                              <div className="space-y-2.5">
                                <p className="text-sm font-semibold text-zinc-900">
                                  What strength / dose were you on?
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {QUICK_DOSE_CHIPS.map((dose) => (
                                    <button
                                      key={dose}
                                      type="button"
                                      onClick={() => updateField("current_dose", dose)}
                                      className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-semibold transition-all cursor-pointer ${
                                        data.current_dose === dose
                                          ? "bg-[#330e53] text-white border-[#330e53]"
                                          : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                      }`}
                                    >
                                      {dose}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  value={data.current_dose}
                                  onChange={(e) =>
                                    updateField("current_dose", e.target.value)
                                  }
                                  placeholder="Or type exact dose (e.g. 5mg)"
                                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                                />
                              </div>

                              {/* Quick-tap Duration */}
                              <div className="space-y-2.5">
                                <p className="text-sm font-semibold text-zinc-900">
                                  How long were you on it?
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  {QUICK_DURATION_CHIPS.map((dur) => (
                                    <button
                                      key={dur}
                                      type="button"
                                      onClick={() => updateField("med_duration", dur)}
                                      className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                        data.med_duration === dur
                                          ? "bg-[#330e53] text-white border-[#330e53]"
                                          : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                      }`}
                                    >
                                      {dur}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Last Dose Timing */}
                              <div className="space-y-2">
                                <p className="text-sm font-semibold text-zinc-900">
                                  When was your very last dose?
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                  {[
                                    "0–5 days ago",
                                    "6–10 days ago",
                                    "11–14 days ago",
                                    "15–30 days ago",
                                    "Over a month ago"
                                  ].map((timing) => (
                                    <button
                                      key={timing}
                                      type="button"
                                      onClick={() => updateField("last_dose", timing)}
                                      className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                        data.last_dose === timing
                                          ? "bg-[#330e53] text-white border-[#330e53]"
                                          : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                      }`}
                                    >
                                      {timing}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* GLP-1 Experience */}
                              <div className="space-y-2.5">
                                <p className="text-sm font-semibold text-zinc-900">
                                  What was your experience like with that GLP-1 medication?
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {QUICK_EXPERIENCE_CHIPS.map((exp) => (
                                    <button
                                      key={exp}
                                      type="button"
                                      onClick={() => updateField("glp_experience", exp)}
                                      className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer ${
                                        data.glp_experience === exp
                                          ? "bg-[#330e53] text-white border-[#330e53]"
                                          : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                      }`}
                                    >
                                      {exp}
                                    </button>
                                  ))}
                                </div>
                                <textarea
                                  rows={2}
                                  value={data.glp_experience}
                                  onChange={(e) =>
                                    updateField("glp_experience", e.target.value)
                                  }
                                  placeholder="Or describe your results, side effects, or reason for stopping..."
                                  className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53] resize-none"
                                />
                              </div>

                              {/* Exclusive Commitment */}
                              <div className="space-y-2">
                                <p className="text-sm font-semibold text-zinc-900">
                                  Would you like to continue your ongoing care exclusively through Lumina?
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  {[
                                    {
                                      val: "yes",
                                      label: "Yes, I'm ready to commit to Lumina"
                                    },
                                    {
                                      val: "no",
                                      label: "No, I'd like to keep my current source"
                                    }
                                  ].map((c) => (
                                    <button
                                      key={c.val}
                                      type="button"
                                      onClick={() => updateField("commit_lumina", c.val)}
                                      className={`p-3 rounded-xl border text-xs font-semibold text-left transition-all cursor-pointer ${
                                        data.commit_lumina === c.val
                                          ? "bg-[#330e53] text-white border-[#330e53]"
                                          : "bg-white border-zinc-200 text-zinc-700 hover:border-[#330e53]/40"
                                      }`}
                                    >
                                      {c.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </motion.div>
                          )}
                      </AnimatePresence>

                      <StepFooter
                        canContinue={
                          data.glp_status === "I'm new and want to get started" ||
                          (Boolean(data.glp_status) &&
                            Boolean(data.current_med_name.trim()) &&
                            Boolean(data.last_dose) &&
                            Boolean(data.glp_experience.trim()) &&
                            Boolean(data.commit_lumina))
                        }
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 11: LIFESTYLE */}
                  {step === "lifestyle" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Daily Habits · Step 11 of 15"
                        titleLeading="Tell us about your"
                        titleAccent="daily routine"
                        subtitle="This helps us share realistic, Nigerian-friendly nutrition and movement tips."
                      />

                      <div className="space-y-5">
                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-zinc-900">
                            How would you describe your current diet?
                          </p>
                          <div className="grid grid-cols-1 gap-2">
                            {[
                              "Mostly healthy",
                              "Mixed — some good, some not so good",
                              "Mostly processed or fast food"
                            ].map((opt) => (
                              <CompactChoiceButton
                                key={opt}
                                label={opt}
                                selected={data.diet === opt}
                                onClick={() => updateField("diet", opt)}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-zinc-900">
                            How active are you currently?
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {[
                              {
                                val: "Sedentary (little to no exercise)",
                                label: "Sedentary — little to no exercise",
                                bars: 1
                              },
                              {
                                val: "Lightly active (1–2x per week)",
                                label: "Lightly active — 1 to 2x / week",
                                bars: 2
                              },
                              {
                                val: "Moderately active (3–4x per week)",
                                label: "Moderately active — 3 to 4x / week",
                                bars: 3
                              },
                              {
                                val: "Very active (5+ times per week)",
                                label: "Very active — 5+ times / week",
                                bars: 4
                              }
                            ].map((act) => {
                              const selected = data.activity === act.val;
                              return (
                                <button
                                  key={act.val}
                                  type="button"
                                  onClick={() => updateField("activity", act.val)}
                                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                    selected
                                      ? "bg-[#faf7fc] border-[#330e53] text-zinc-950 shadow-xs"
                                      : "bg-white border-zinc-200 text-zinc-700 hover:border-[#330e53]/40"
                                  }`}
                                >
                                  <span className="text-xs font-semibold leading-snug">
                                    {act.label}
                                  </span>
                                  <div
                                    className="flex items-end gap-0.5 shrink-0"
                                    aria-hidden="true"
                                  >
                                    {[1, 2, 3, 4].map((b) => (
                                      <span
                                        key={b}
                                        className={`w-1 rounded-full ${
                                          b <= act.bars
                                            ? selected
                                              ? "bg-[#330e53]"
                                              : "bg-zinc-400"
                                            : "bg-zinc-200"
                                        }`}
                                        style={{ height: `${6 + b * 3}px` }}
                                      />
                                    ))}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-zinc-900">
                            Have you ever worked with a doctor or nutritionist for weight loss?
                          </p>
                          <div className="grid grid-cols-2 gap-2.5">
                            {["Yes", "No"].map((opt) => (
                              <CompactChoiceButton
                                key={opt}
                                label={opt}
                                selected={data.worked_with_professional === opt}
                                onClick={() =>
                                  updateField("worked_with_professional", opt)
                                }
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <StepFooter
                        canContinue={Boolean(
                          data.diet && data.activity && data.worked_with_professional
                        )}
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 12: PERSONALISE YOUR PLAN */}
                  {step === "personalise" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Personalising Your Plan · Step 12 of 15"
                        titleLeading="What matters most as you"
                        titleAccent="get started?"
                        subtitle="This helps us match your treatment plan, pricing walkthrough, and support."
                      />

                      <div className="space-y-5">
                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-zinc-900">
                            Your top priority
                          </p>
                          <div className="grid grid-cols-2 gap-2.5">
                            {[
                              "Strong results",
                              "Safety",
                              "Affordability",
                              "Convenience"
                            ].map((opt) => (
                              <CompactChoiceButton
                                key={opt}
                                label={opt}
                                selected={data.priority === opt}
                                onClick={() => updateField("priority", opt)}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-zinc-900">
                            Are you open to lifestyle changes alongside medication?
                          </p>
                          <div className="grid grid-cols-2 gap-2.5">
                            {[
                              "Both",
                              "Reduce calorie intake",
                              "Increase physical activity",
                              "Not at the moment"
                            ].map((opt) => (
                              <CompactChoiceButton
                                key={opt}
                                label={opt}
                                selected={data.lifestyle_change === opt}
                                onClick={() => updateField("lifestyle_change", opt)}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-zinc-900">
                            Investment readiness
                          </p>
                          <div className="space-y-2">
                            {[
                              {
                                val: "Ready to invest in a solution that works",
                                label: "I'm ready to invest in a solution that works"
                              },
                              {
                                val: "Want to understand cost first",
                                label: "I'd like to understand the cost before deciding"
                              },
                              {
                                val: "Looking for most affordable option",
                                label: "I'm looking for the most affordable option"
                              },
                              {
                                val: "not_ready",
                                label: "I'm not ready to spend money right now"
                              }
                            ].map((opt) => (
                              <CompactChoiceButton
                                key={opt.val}
                                label={opt.label}
                                selected={data.budget_intent === opt.val}
                                onClick={() => updateField("budget_intent", opt.val)}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      <StepFooter
                        canContinue={Boolean(
                          data.priority && data.lifestyle_change && data.budget_intent
                        )}
                        onContinue={() => {
                          if (data.budget_intent === "not_ready") {
                            setDisqualifiedFromStep("personalise");
                            setDisqualifier("not_ready");
                            return;
                          }
                          goNext();
                        }}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 13: MOTIVATION + SOURCE */}
                  {step === "commitment" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Commitment Check · Step 13 of 15"
                        titleLeading="How motivated do you feel"
                        titleAccent="right now?"
                        subtitle="Rate your readiness to follow a weekly routine with Lumina guidance."
                      />

                      <div className="bg-[#faf7fc] border border-[#330e53]/15 rounded-2xl p-5 sm:p-6 space-y-4">
                        <div className="grid grid-cols-5 gap-2 sm:gap-3">
                          {[1, 2, 3, 4, 5].map((num) => {
                            const active = data.motivation === num;
                            return (
                              <motion.button
                                key={num}
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={() => updateField("motivation", num)}
                                className={`h-14 rounded-2xl border font-mono font-bold text-lg tabular-nums transition-all cursor-pointer ${
                                  active
                                    ? "bg-[#330e53] text-white border-[#330e53] shadow-md"
                                    : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                }`}
                              >
                                {num}
                              </motion.button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between text-xs text-zinc-500">
                          <span>1 · Not ready</span>
                          <span className="font-semibold text-[#330e53]">
                            {data.motivation
                              ? MOTIVATION_LABELS[data.motivation]
                              : "Tap a number"}
                          </span>
                          <span>5 · All in</span>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <p className="text-sm font-semibold text-zinc-900">
                          How did you hear about Lumina Wellness?
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {[
                            "Instagram / Facebook",
                            "WhatsApp",
                            "Friend or family referral",
                            "Google",
                            "Other"
                          ].map((src) => (
                            <CompactChoiceButton
                              key={src}
                              label={src}
                              selected={data.source === src}
                              onClick={() => updateField("source", src)}
                            />
                          ))}
                        </div>
                      </div>

                      <StepFooter
                        canContinue={Boolean(data.motivation && data.source)}
                        onContinue={goNext}
                        onBack={goBack}
                      />
                    </div>
                  )}

                  {/* STEP 14: CONTACT DETAILS & CONSENTS */}
                  {step === "contact_consents" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Confidential Details · Step 14 of 15"
                        titleLeading="Where should we send"
                        titleAccent="your personalized plan?"
                        subtitle="Your answers are strictly private and reviewed only by our care team."
                      />

                      <div className="bg-[#faf8fc] border border-zinc-200 rounded-2xl p-5 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="sm:col-span-2">
                            <label
                              htmlFor="intake-full-name"
                              className="block text-xs font-semibold text-zinc-700 mb-1.5"
                            >
                              Full Name
                            </label>
                            <input
                              id="intake-full-name"
                              type="text"
                              value={data.name}
                              onChange={(e) => updateField("name", e.target.value)}
                              placeholder="Enter your full name"
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="intake-dob"
                              className="block text-xs font-semibold text-zinc-700 mb-1.5"
                            >
                              Date of Birth
                            </label>
                            <input
                              id="intake-dob"
                              type="date"
                              value={data.dob}
                              onChange={(e) => updateField("dob", e.target.value)}
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-900 focus:outline-none focus:border-[#330e53]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="intake-state"
                              className="block text-xs font-semibold text-zinc-700 mb-1.5"
                            >
                              State (for cold-chain delivery)
                            </label>
                            <select
                              id="intake-state"
                              value={data.state}
                              onChange={(e) => updateField("state", e.target.value)}
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-900 focus:outline-none focus:border-[#330e53]"
                            >
                              <option value="">Select your state</option>
                              {NIGERIAN_STATES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <span className="block text-xs font-semibold text-zinc-700 mb-1.5">
                            Gender
                          </span>
                          <div className="grid grid-cols-3 gap-2">
                            {["Female", "Male", "Prefer not to say"].map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() => updateField("gender", g)}
                                className={`py-2.5 px-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                  data.gender === g
                                    ? "bg-[#330e53] text-white border-[#330e53]"
                                    : "bg-white text-zinc-700 border-zinc-200 hover:border-[#330e53]/40"
                                }`}
                              >
                                {g}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="intake-email"
                              className="block text-xs font-semibold text-zinc-700 mb-1.5"
                            >
                              Email Address
                            </label>
                            <input
                              id="intake-email"
                              type="email"
                              value={data.email}
                              onChange={(e) => updateField("email", e.target.value)}
                              placeholder="you@email.com"
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="intake-whatsapp"
                              className="block text-xs font-semibold text-zinc-700 mb-1.5"
                            >
                              WhatsApp Number
                            </label>
                            <input
                              id="intake-whatsapp"
                              type="tel"
                              value={data.phone}
                              onChange={(e) => updateField("phone", e.target.value)}
                              placeholder="0803 000 0000"
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Clinical Consents */}
                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-zinc-900">
                          Please confirm the following
                        </p>

                        {[
                          {
                            key: "consent_adult" as const,
                            text: "I understand that Lumina Wellness products are strictly for adults aged 18 and above."
                          },
                          {
                            key: "consent_results" as const,
                            text: "I understand that results vary by individual and are not guaranteed."
                          },
                          {
                            key: "consent_accurate" as const,
                            text: "I confirm that the medical and health information I have provided is accurate."
                          },
                          {
                            key: "consent_medical" as const,
                            text: "I understand that Lumina Wellness guidance does not replace advice from my personal physician."
                          }
                        ].map((c) => {
                          const checked = data[c.key];
                          return (
                            <button
                              key={c.key}
                              type="button"
                              onClick={() => updateField(c.key, !checked)}
                              className={`w-full flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                                checked
                                  ? "bg-[#faf7fc] border-[#330e53]/45"
                                  : "bg-white border-zinc-200 hover:border-zinc-300"
                              }`}
                            >
                              <SelectionCheck checked={checked} square />
                              <span className="text-xs text-zinc-700 leading-relaxed">
                                {c.text}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {validationError && (
                        <div
                          role="alert"
                          className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2"
                        >
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{validationError}</span>
                        </div>
                      )}

                      <StepFooter
                        canContinue={true}
                        onContinue={handleContactContinue}
                        onBack={goBack}
                      />

                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
                        <Lock className="w-3.5 h-3.5 text-[#330e53]" />
                        <span>100% confidential clinical intake review</span>
                      </div>
                    </div>
                  )}

                  {/* STEP 15: WHEN WOULD YOU LIKE TO START? (FINAL QUESTION AT THE END) */}
                  {step === "start_timing" && (
                    <div className="space-y-6">
                      <StepHeader
                        meta="Final Question · Step 15 of 15"
                        titleLeading="When would you like to"
                        titleAccent="get started?"
                        subtitle="Let our care team know your preferred timeline so we can prioritize your dispatch or consultation."
                      />

                      <div className="space-y-3">
                        {[
                          {
                            badge: "Now",
                            label: "Right away — I'm ready to start now",
                            sub: "Priority review & immediate cold-chain dispatch arrangement",
                            icon: Zap
                          },
                          {
                            badge: "7 Days",
                            label: "Within the next 7 days",
                            sub: "Confirm my starter protocol first, then begin this week",
                            icon: CalendarClock
                          },
                          {
                            badge: "30 Days",
                            label: "Within the next month",
                            sub: "Planning ahead for the upcoming month",
                            icon: Clock
                          },
                          {
                            badge: "Later",
                            label: "I'm still exploring my options",
                            sub: "Just looking to understand suitability & ask questions",
                            icon: Compass
                          }
                        ].map((opt, idx) => {
                          const Icon = opt.icon;
                          const selected = data.start_timing === opt.label;
                          return (
                            <motion.button
                              key={opt.label}
                              type="button"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.04, duration: 0.25 }}
                              whileTap={{ scale: 0.985 }}
                              onClick={() => updateField("start_timing", opt.label)}
                              className={`w-full flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border text-left transition-all cursor-pointer min-h-[60px] hover:-translate-y-0.5 ${
                                selected
                                  ? "bg-[#faf7fc] border-[#330e53] shadow-[0_8px_24px_rgba(51,14,83,0.10)]"
                                  : "bg-white border-zinc-200 hover:border-[#330e53]/40"
                              }`}
                            >
                              <div className="flex items-center gap-3.5">
                                <div
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                    selected
                                      ? "bg-[#330e53] text-white"
                                      : "bg-[#faf7fc] text-[#330e53]"
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </div>
                                <div className="space-y-0.5">
                                  <span className="block text-sm sm:text-[15px] font-semibold text-zinc-900">
                                    {opt.label}
                                  </span>
                                  <span className="block text-xs text-zinc-500">
                                    {opt.sub}
                                  </span>
                                </div>
                              </div>
                              <SelectionCheck checked={selected} />
                            </motion.button>
                          );
                        })}
                      </div>

                      <StepFooter
                        canContinue={Boolean(data.start_timing)}
                        onContinue={() => goTo("analyzing", 1)}
                        onBack={goBack}
                        ctaLabel="Complete Assessment & View Plan"
                        hint="Select your preferred timeline to finish"
                      />
                    </div>
                  )}

                  {/* STEP 16: ANALYZING TRANSITION */}
                  {step === "analyzing" && (
                    <div className="py-6 sm:py-10 text-center space-y-6">
                      <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                        <motion.div
                          animate={
                            prefersReducedMotion ? undefined : { rotate: 360 }
                          }
                          transition={{
                            repeat: Infinity,
                            duration: 1.35,
                            ease: "linear"
                          }}
                          className="absolute inset-0 rounded-full border-[3px] border-[#330e53]/15 border-t-[#330e53]"
                        />
                        <Activity className="w-7 h-7 text-[#330e53]" />
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-mono text-[#330e53] font-semibold">
                          Ref · {data.ref_code}
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 tracking-tight">
                          Preparing your clinical profile,{" "}
                          <em
                            className="italic font-semibold text-[#330e53]"
                            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                          >
                            {firstName}
                          </em>
                        </h2>
                        <p className="text-xs sm:text-sm text-zinc-500">
                          Reviewing your safety screening and weight goals
                        </p>
                      </div>

                      <div className="max-w-sm mx-auto space-y-2.5 text-left">
                        {[
                          "Checking safety & contraindications",
                          "Calculating BMI & target pace",
                          "Preparing your clinical review summary"
                        ].map((label, idx) => {
                          const completed = analyzingStage >= idx;
                          return (
                            <motion.div
                              key={label}
                              initial={{ opacity: 0.4 }}
                              animate={{ opacity: completed ? 1 : 0.45 }}
                              className={`flex items-center gap-3 p-3.5 rounded-xl border ${
                                completed
                                  ? "bg-[#faf7fc] border-[#330e53]/25"
                                  : "bg-zinc-50 border-zinc-200/70"
                              }`}
                            >
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                  completed
                                    ? "bg-[#330e53] text-white"
                                    : "bg-zinc-200 text-zinc-500"
                                }`}
                              >
                                <Check className="w-3 h-3 stroke-[3]" />
                              </div>
                              <span className="text-xs font-semibold text-zinc-800">
                                {label}
                              </span>
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* STEP 17: DONE / RESULTS SCREEN (NO PRODUCT RECOMMENDATION + BUZZING WHATSAPP DOCTOR CTA) */}
                  {step === "done" && (
                    <div className="space-y-6">
                      {/* Header */}
                      <div className="text-center space-y-3">
                        <motion.div
                          initial={{ scale: 0.75, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ type: "spring", stiffness: 280, damping: 18 }}
                          className="w-12 h-12 mx-auto rounded-2xl bg-[#330e53] text-white flex items-center justify-center shadow-sm"
                        >
                          <ShieldCheck className="w-6 h-6" />
                        </motion.div>

                        <h1 className="text-3xl sm:text-4xl font-extrabold text-zinc-950 tracking-tight leading-tight text-balance">
                          {firstName}, Your{" "}
                          <em
                            className="italic font-semibold text-[#330e53]"
                            style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                          >
                            Results Are In.
                          </em>
                        </h1>
                      </div>

                      {/* Your BMI Card */}
                      <div className="rounded-2xl bg-[#faf7fc] border border-[#330e53]/18 p-6 sm:p-7 text-center space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#330e53]">
                          Your BMI
                        </p>
                        <p className="text-5xl sm:text-6xl font-extrabold font-mono tabular-nums text-zinc-950 tracking-tight">
                          {bmi ?? "—"}
                        </p>
                        <p className="text-sm text-zinc-600 max-w-sm mx-auto leading-relaxed pt-1">
                          Our medical team will review this together with your health history.
                        </p>
                      </div>

                      {/* What Happens Next */}
                      <div className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
                        <h2 className="text-sm font-bold text-zinc-950">
                          What Happens Next
                        </h2>

                        <div className="space-y-3">
                          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[#faf8fc] border border-zinc-200/70">
                            <span className="w-7 h-7 rounded-full bg-[#330e53] text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                              1
                            </span>
                            <span className="text-sm font-semibold text-zinc-900">
                              Free chat with our medical team
                            </span>
                          </div>

                          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-[#faf8fc] border border-zinc-200/70">
                            <span className="w-7 h-7 rounded-full bg-[#330e53] text-white text-xs font-mono font-bold flex items-center justify-center shrink-0">
                              2
                            </span>
                            <span className="text-sm font-semibold text-zinc-900">
                              Your personal treatment plan
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Primary Gently Buzzing WhatsApp Doctor CTA */}
                      <div className="pt-1">
                        <a
                          id="intake-send-whatsapp-btn"
                          href={whatsappSubmitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="animate-whatsapp-buzz w-full inline-flex items-center justify-center gap-3 py-4.5 px-6 rounded-full text-sm sm:text-base font-bold text-white bg-[#25D366] hover:bg-[#1fb355] active:scale-[0.99] transition-colors cursor-pointer"
                        >
                          <svg
                            className="w-5 h-5 shrink-0 fill-current text-white"
                            viewBox="0 0 24 24"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.746.953 3.71 1.454 5.709 1.455h.008c6.56 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                          </svg>
                          <span>Share your results with us on WhatsApp</span>
                          <ExternalLink className="w-4 h-4 shrink-0" />
                        </a>
                      </div>

                      {/* Reference + Secondary Actions */}
                      <div className="space-y-3 pt-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-mono text-zinc-500 px-1">
                          <span>Ref: {data.ref_code}</span>
                          <span className="inline-flex items-center gap-1.5">
                            {emailReportStatus === "sent" && data.email ? (
                              <>
                                <Mail className="w-3 h-3 text-[#330e53]" />
                                <span>Report sent to {data.email}</span>
                              </>
                            ) : emailReportStatus === "sending" ? (
                              <span>Sending report to {data.email}...</span>
                            ) : saveStatus === "saved" ? (
                              "Assessment recorded"
                            ) : saveStatus === "saving" ? (
                              "Saving assessment..."
                            ) : (
                              "Ready for WhatsApp review"
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            onClick={goBack}
                            className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-full text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-all cursor-pointer"
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Edit Answers</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleCopySummary}
                            className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-full text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-all cursor-pointer"
                          >
                            {copiedSummary ? (
                              <>
                                <CheckCheck className="w-3.5 h-3.5 text-[#330e53]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy Summary</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-full text-xs font-semibold text-[#330e53] bg-[#faf7fc] hover:bg-[#f2eaf9] border border-[#330e53]/20 transition-all cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Lumina Home</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-zinc-400 text-center leading-relaxed">
                        Lumina Wellness provides structured weight-management guidance and does not replace a personal medical diagnosis. All assessment answers remain strictly confidential.
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </div>
      </main>

      {/* Restart Confirmation Modal */}
      <AnimatePresence>
        {showRestartConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowRestartConfirm(false)}
              className="absolute inset-0 bg-zinc-950/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="restart-quiz-title"
              className="relative w-full max-w-sm bg-white border border-zinc-200 rounded-3xl p-6 shadow-2xl space-y-4 z-10"
            >
              <h3
                id="restart-quiz-title"
                className="text-lg font-extrabold text-zinc-950"
              >
                Start assessment over?
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                Your current answers will be cleared and you'll return to the first question.
              </p>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRestartConfirm(false)}
                  className="flex-1 py-3 px-4 rounded-full text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 transition-colors cursor-pointer"
                >
                  Keep Going
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex-1 py-3 px-4 rounded-full text-xs font-bold text-white bg-[#330e53] hover:bg-[#43146d] transition-colors cursor-pointer"
                >
                  Restart
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Reusable Clean Subcomponents ---------- */

function StepHeader({
  meta,
  titleLeading,
  titleAccent,
  subtitle
}: {
  meta: string;
  titleLeading: string;
  titleAccent: string;
  subtitle?: string;
}) {
  return (
    <div className="space-y-2.5">
      <p className="text-xs font-mono text-[#330e53] font-semibold">{meta}</p>
      <h1 className="text-2xl sm:text-4xl font-extrabold text-zinc-950 tracking-tight leading-tight text-balance">
        {titleLeading}{" "}
        <em
          className="italic font-semibold text-[#330e53]"
          style={{ fontFamily: "'Fraunces', Georgia, serif" }}
        >
          {titleAccent}
        </em>
      </h1>
      {subtitle && (
        <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
  );
}

function SelectionCheck({
  checked,
  square = false
}: {
  checked: boolean;
  square?: boolean;
}) {
  return (
    <span
      className={`w-5 h-5 shrink-0 flex items-center justify-center border transition-all ${
        square ? "rounded-md" : "rounded-full"
      } ${
        checked
          ? "bg-[#330e53] border-[#330e53] text-white"
          : "bg-white border-zinc-300 text-transparent"
      }`}
    >
      <Check className="w-3 h-3 stroke-[3]" />
    </span>
  );
}

function SingleOptionCard({
  index,
  badge,
  label,
  description,
  selected,
  safetyTag,
  onSelect
}: {
  key?: string | number;
  index: number;
  badge?: string;
  label: string;
  description?: string;
  selected: boolean;
  safetyTag?: string;
  onSelect: () => void;
}) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.25 }}
      whileTap={{ scale: 0.988 }}
      onClick={onSelect}
      className={`w-full flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl border text-left transition-all cursor-pointer min-h-[58px] hover:-translate-y-0.5 ${
        selected
          ? "bg-[#faf7fc] border-[#330e53] shadow-[0_8px_24px_rgba(51,14,83,0.10)]"
          : "bg-white border-zinc-200 hover:border-[#330e53]/40"
      }`}
    >
      <div className="flex items-start gap-3.5">
        {badge && (
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold shrink-0 mt-0.5 transition-colors ${
              selected
                ? "bg-[#330e53] text-white"
                : "bg-[#faf7fc] text-[#330e53] border border-[#330e53]/15"
            }`}
          >
            {badge}
          </span>
        )}
        <div className="space-y-0.5">
          <span className="block text-sm sm:text-[15px] font-semibold text-zinc-900">
            {label}
          </span>
          {description && (
            <span className="block text-xs text-zinc-500">{description}</span>
          )}
          {safetyTag && (
            <span className="block text-[11px] font-medium text-rose-600 mt-0.5">
              {safetyTag}
            </span>
          )}
        </div>
      </div>
      <SelectionCheck checked={selected} />
    </motion.button>
  );
}

function MultiOptionCard({
  index,
  label,
  selected,
  onToggle
}: {
  key?: string | number;
  index: number;
  label: string;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.035, duration: 0.22 }}
      whileTap={{ scale: 0.988 }}
      onClick={onToggle}
      className={`w-full flex items-center justify-between gap-4 p-4 rounded-2xl border text-left transition-all cursor-pointer min-h-[52px] hover:-translate-y-0.5 ${
        selected
          ? "bg-[#faf7fc] border-[#330e53] shadow-[0_6px_20px_rgba(51,14,83,0.08)]"
          : "bg-white border-zinc-200 hover:border-[#330e53]/40"
      }`}
    >
      <span className="text-sm font-semibold text-zinc-900">{label}</span>
      <SelectionCheck checked={selected} square />
    </motion.button>
  );
}

function CompactChoiceButton({
  label,
  selected,
  onClick
}: {
  key?: string | number;
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.985 }}
      onClick={onClick}
      className={`w-full flex items-center justify-between gap-2 px-4 py-3.5 rounded-2xl border text-left text-xs sm:text-sm font-semibold transition-all cursor-pointer min-h-[48px] ${
        selected
          ? "bg-[#faf7fc] border-[#330e53] text-[#330e53] shadow-xs"
          : "bg-white border-zinc-200 text-zinc-800 hover:border-[#330e53]/40"
      }`}
    >
      <span>{label}</span>
      <SelectionCheck checked={selected} />
    </motion.button>
  );
}

function StepFooter({
  canContinue,
  onContinue,
  onBack,
  ctaLabel = "Continue",
  hint
}: {
  canContinue: boolean;
  onContinue: () => void;
  onBack?: () => void;
  ctaLabel?: string;
  hint?: string;
}) {
  return (
    <div className="pt-2 space-y-2">
      <div className="flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center justify-center gap-1.5 py-4 px-5 rounded-full text-sm font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-all cursor-pointer active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
        )}

        <button
          type="button"
          disabled={!canContinue}
          onClick={onContinue}
          className={`flex-1 inline-flex items-center justify-center gap-2 py-4 px-6 rounded-full text-sm font-bold transition-all ${
            canContinue
              ? "bg-[#330e53] hover:bg-[#43146d] text-white shadow-md cursor-pointer active:scale-[0.99]"
              : "bg-zinc-200 text-zinc-400 cursor-not-allowed"
          }`}
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
      {hint && !canContinue && (
        <p className="text-center text-xs text-zinc-400">{hint}</p>
      )}
    </div>
  );
}

function AutoAdvanceCue({
  canContinue,
  onContinue,
  onBack
}: {
  canContinue: boolean;
  onContinue: () => void;
  onBack: () => void;
}) {
  if (canContinue) {
    return <StepFooter canContinue onContinue={onContinue} onBack={onBack} />;
  }
  return (
    <div className="pt-2 flex items-center justify-between gap-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-full text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 transition-all cursor-pointer active:scale-95"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Previous question</span>
      </button>
      <p className="text-xs text-zinc-400">Tap an option to continue</p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs sm:text-sm">
      <span className="text-zinc-500 font-medium">{label}</span>
      <span className="text-zinc-950 font-semibold text-right font-mono tabular-nums">
        {value}
      </span>
    </div>
  );
}
