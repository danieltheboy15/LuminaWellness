import { useEffect, useMemo, useState, useCallback, type FormEvent } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User as FirebaseUser
} from "firebase/auth";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import {
  Search,
  Download,
  RefreshCw,
  LogOut,
  ShieldCheck,
  ExternalLink,
  Lock,
  AlertCircle,
  Loader2,
  ArrowUpRight,
  ChevronRight,
  Eye,
  EyeOff
} from "lucide-react";
import { BRAND_CONFIG } from "../../config";
import { NIGERIAN_STATES } from "../../utils/intakeHelpers";
import {
  auth,
  checkIsAdmin,
  deleteIntakeSubmissionAdmin,
  fetchCMSCounts,
  fetchIntakeSubmissionsPage,
  googleProvider,
  updateIntakeSubmissionAdmin
} from "../../lib/firebase";
import type {
  CMSCounts,
  IntakeSubmissionRecord,
  SubmissionOutcome,
  SubmissionStatus
} from "../../types/cms";
import SubmissionDetailDrawer from "./SubmissionDetailDrawer";
import {
  STATUS_OPTIONS,
  exportSubmissionsToCsv,
  formatDateTime,
  getStatusMeta
} from "./cmsUtils";

interface LuminaCMSProps {
  onNavigateWebsite: () => void;
  onNavigateIntake: () => void;
}

export default function LuminaCMS({
  onNavigateWebsite,
  onNavigateIntake
}: LuminaCMSProps) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Email & Password sign-in inputs
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [signingInEmail, setSigningInEmail] = useState(false);

  // KPI + Submissions Data
  const [counts, setCounts] = useState<CMSCounts>({
    total: 0,
    newCount: 0,
    eligibleCount: 0,
    readyNowCount: 0,
    avgBmi: null
  });
  const [records, setRecords] = useState<IntakeSubmissionRecord[]>([]);
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | "all">("all");
  const [outcomeFilter, setOutcomeFilter] = useState<SubmissionOutcome | "all">("all");
  const [stateFilter, setStateFilter] = useState<string>("all");
  const [timingFilter, setTimingFilter] = useState<string>("all");

  // Selected Record Drawer
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Auth lifecycle
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      setCheckingRole(true);
      try {
        const ok = await checkIsAdmin(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified
        );
        setIsAdmin(ok);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : "Failed to verify CMS access."
        );
        setIsAdmin(false);
      } finally {
        setCheckingRole(false);
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const loadCMSData = useCallback(async () => {
    if (!authReady || !user || !isAdmin) return;
    setLoadingList(true);
    try {
      const [countsRes, pageRes] = await Promise.all([
        fetchCMSCounts(),
        fetchIntakeSubmissionsPage({
          status: statusFilter,
          outcome: outcomeFilter,
          pageSize: 50
        })
      ]);
      setCounts(countsRes);
      setRecords(pageRes.items);
      setLastDoc(pageRes.lastDoc);
      setHasMore(pageRes.hasMore);
    } finally {
      setLoadingList(false);
    }
  }, [authReady, user, isAdmin, statusFilter, outcomeFilter]);

  useEffect(() => {
    void loadCMSData();
  }, [loadCMSData]);

  const handleLoadMore = async () => {
    if (!lastDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const pageRes = await fetchIntakeSubmissionsPage({
        status: statusFilter,
        outcome: outcomeFilter,
        pageSize: 50,
        cursor: lastDoc
      });
      setRecords((prev) => [...prev, ...pageRes.items]);
      setLastDoc(pageRes.lastDoc);
      setHasMore(pageRes.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    const email = loginEmail.trim();
    if (!email || !loginPassword) {
      setAuthError("Please enter both your email address and password.");
      return;
    }
    setAuthError(null);
    setSigningInEmail(true);
    try {
      await signInWithEmailAndPassword(auth, email, loginPassword);
      setLoginPassword("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("auth/operation-not-allowed")) {
        setAuthError(
          "Email/Password login is not enabled in Firebase Console yet. Enable it under Authentication -> Sign-in method, or sign in with Google above."
        );
      } else if (
        msg.includes("auth/invalid-credential") ||
        msg.includes("auth/wrong-password") ||
        msg.includes("auth/user-not-found")
      ) {
        setAuthError(
          "Incorrect email or password, or the staff user has not been created in Firebase Authentication yet."
        );
      } else {
        setAuthError(msg || "Sign-in did not complete.");
      }
    } finally {
      setSigningInEmail(false);
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Google Sign-In did not complete."
      );
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveAdminFields = async (
    submissionId: string,
    patch: {
      status: SubmissionStatus;
      assignedDoctor: string;
      clinicalNotes: string;
      whatsappSent: boolean;
    }
  ) => {
    await updateIntakeSubmissionAdmin(submissionId, patch);
    setRecords((prev) =>
      prev.map((item) =>
        item.id === submissionId
          ? {
              ...item,
              ...patch,
              updatedAtMs: Date.now()
            }
          : item
      )
    );
    const updatedCounts = await fetchCMSCounts();
    setCounts(updatedCounts);
  };

  const handleDeleteSubmission = async (submissionId: string) => {
    await deleteIntakeSubmissionAdmin(submissionId);
    setRecords((prev) => prev.filter((item) => item.id !== submissionId));
    const updatedCounts = await fetchCMSCounts();
    setCounts(updatedCounts);
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      if (stateFilter !== "all" && rec.state !== stateFilter) return false;
      if (timingFilter !== "all") {
        const lower = rec.startTiming.toLowerCase();
        if (timingFilter === "now" && !lower.includes("right away")) return false;
        if (timingFilter === "7days" && !lower.includes("7 days")) return false;
        if (timingFilter === "month" && !lower.includes("month")) return false;
        if (timingFilter === "exploring" && !lower.includes("exploring")) return false;
      }
      if (!q) return true;
      return (
        rec.refCode.toLowerCase().includes(q) ||
        rec.name.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        rec.phone.toLowerCase().includes(q) ||
        rec.state.toLowerCase().includes(q) ||
        rec.glpStatus.toLowerCase().includes(q) ||
        rec.currentMedName.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, stateFilter, timingFilter]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedRecordId) ?? null,
    [records, selectedRecordId]
  );

  // Loading / Auth Gate Screens
  if (!authReady || checkingRole) {
    return (
      <div className="min-h-screen bg-[#f6f3fa] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-semibold text-[#330e53]">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading clinical workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#f6f3fa] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-3xl p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#330e53] text-white flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#330e53] font-semibold pt-1">
              Lumina Wellness Operations
            </p>
            <h1 className="text-2xl font-extrabold text-zinc-950 tracking-tight">
              Clinical Intake CMS
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Sign in with your authorized clinical account to view patient assessments and notes.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-start gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="w-full inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-xl bg-[#330e53] hover:bg-[#43146d] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-zinc-200 w-full" />
            <span className="bg-white px-3 text-[11px] font-medium text-zinc-400 uppercase tracking-wider shrink-0">
              Or sign in with email
            </span>
            <div className="border-t border-zinc-200 w-full" />
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-3.5 text-left">
            <div>
              <label
                htmlFor="cms-login-email"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Staff Email
              </label>
              <input
                id="cms-login-email"
                type="email"
                autoComplete="username"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="contact@luminawellness.ng"
                className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
              />
            </div>

            <div>
              <label
                htmlFor="cms-login-password"
                className="block text-xs font-semibold text-zinc-700 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="cms-login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-zinc-200 pl-3.5 pr-10 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#330e53]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingInEmail}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-55 text-zinc-900 text-sm font-semibold transition-colors cursor-pointer"
            >
              {signingInEmail && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{signingInEmail ? "Signing in..." : "Sign in with Email"}</span>
            </button>
          </form>

          <div className="pt-2 border-t border-zinc-100 flex items-center justify-center gap-4 text-xs text-zinc-500">
            <button
              type="button"
              onClick={onNavigateWebsite}
              className="hover:text-[#330e53] font-medium cursor-pointer"
            >
              ← Back to Website
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={onNavigateIntake}
              className="hover:text-[#330e53] font-medium cursor-pointer"
            >
              Open Intake Form
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#f6f3fa] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-3xl p-8 shadow-sm space-y-5 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-zinc-950">
              Unauthorized Account
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Signed in as <strong className="text-zinc-900">{user.email}</strong>. Please sign in with your authorized Lumina clinical account to access patient records.
            </p>
          </div>

          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#330e53] hover:bg-[#43146d] text-xs font-bold text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Account</span>
            </button>
            <button
              type="button"
              onClick={onNavigateWebsite}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer"
            >
              <span>Return to Website</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f4fa] text-zinc-900 flex flex-col">
      {/* Top Clinical Console Header */}
      <header className="sticky top-0 z-30 bg-[#330e53] text-white border-b border-[#4a1677]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={BRAND_CONFIG.logoUrl}
              alt="Lumina Wellness"
              className="h-9 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="hidden sm:block border-l border-white/20 pl-3">
              <p className="text-xs font-bold tracking-tight">Clinical CMS</p>
              <p className="text-[11px] text-purple-200 truncate">
                Intake &amp; Patient Triage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onNavigateIntake}
              className="hidden md:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              <span>Intake Quiz</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onNavigateWebsite}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 text-xs font-medium text-purple-100 cursor-pointer"
            >
              <span>Website</span>
            </button>
            <div className="hidden lg:block text-right">
              <p className="text-xs font-semibold leading-none">
                {user.displayName || "Admin"}
              </p>
              <p className="text-[11px] text-purple-200 mt-0.5">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <KpiCard
            label="Total Assessments"
            value={String(counts.total)}
            sub={`${counts.eligibleCount} eligible screened`}
          />
          <KpiCard
            label="New / Awaiting Review"
            value={String(counts.newCount)}
            sub="Unreviewed intake forms"
            accent
          />
          <KpiCard
            label="Ready Immediately"
            value={String(counts.readyNowCount)}
            sub="Selected 'Right away'"
          />
          <KpiCard
            label="Average BMI"
            value={counts.avgBmi !== null ? String(counts.avgBmi) : "—"}
            sub="Across completed metrics"
          />
        </section>

        {/* Filter & Action Toolbar */}
        <section className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, ref code (LM-...), email, phone, state, or GLP-1 med..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 bg-[#fafafb] text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#330e53]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => void loadCMSData()}
                disabled={loadingList}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                disabled={filteredRecords.length === 0}
                onClick={() => exportSubmissionsToCsv(filteredRecords)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#330e53] hover:bg-[#43146d] disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV ({filteredRecords.length})</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <select
              aria-label="Filter by workflow status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as SubmissionStatus | "all")
              }
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:outline-none focus:border-[#330e53]"
            >
              <option value="all">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by clinical outcome"
              value={outcomeFilter}
              onChange={(e) =>
                setOutcomeFilter(e.target.value as SubmissionOutcome | "all")
              }
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:outline-none focus:border-[#330e53]"
            >
              <option value="all">All Outcomes</option>
              <option value="eligible">Eligible</option>
              <option value="disqualified">Disqualified</option>
            </select>

            <select
              aria-label="Filter by start timeline"
              value={timingFilter}
              onChange={(e) => setTimingFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:outline-none focus:border-[#330e53]"
            >
              <option value="all">All Start Timelines</option>
              <option value="now">Ready Right Away</option>
              <option value="7days">Within 7 Days</option>
              <option value="month">Within Next Month</option>
              <option value="exploring">Still Exploring</option>
            </select>

            <select
              aria-label="Filter by delivery state"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 focus:outline-none focus:border-[#330e53]"
            >
              <option value="all">All States</option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Submissions Table */}
        <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
          {loadingList && records.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#330e53] mx-auto" />
              <p className="text-xs font-medium text-zinc-500">
                Loading intake submissions...
              </p>
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-base font-bold text-zinc-900">
                No matching intake submissions
              </p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                {records.length === 0
                  ? "Completed and screened client intake assessments will appear here automatically in real time."
                  : "Try clearing or adjusting your search query or status filters."}
              </p>
              {records.length === 0 && (
                <button
                  type="button"
                  onClick={onNavigateIntake}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#330e53] text-white text-xs font-bold cursor-pointer"
                >
                  <span>Open Intake Quiz</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-[#fafafb] text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    <th className="py-3.5 px-4">Reference &amp; Date</th>
                    <th className="py-3.5 px-4">Patient</th>
                    <th className="py-3.5 px-4">State &amp; Timeline</th>
                    <th className="py-3.5 px-4">BMI &amp; Weight</th>
                    <th className="py-3.5 px-4">Outcome</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-sm">
                  {filteredRecords.map((rec) => {
                    const statusMeta = getStatusMeta(rec.status);
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedRecordId(rec.id)}
                        className="hover:bg-[#faf7fc]/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-mono text-xs font-bold text-[#330e53]">
                            {rec.refCode}
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-0.5 whitespace-nowrap">
                            {formatDateTime(rec.createdAtMs)}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-semibold text-zinc-950">
                            {rec.name || "Pre-Contact Screening"}
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5 font-mono">
                            {rec.phone || rec.email || "—"}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <p className="font-medium text-zinc-900">
                            {rec.state || "—"}
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5 max-w-[180px] truncate">
                            {rec.startTiming || "—"}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top font-mono tabular-nums">
                          <p className="font-bold text-zinc-950">
                            BMI {rec.bmi || "—"}
                          </p>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {rec.weight}kg → {rec.goalWeight}kg
                          </p>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                              rec.outcome === "eligible"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-rose-50 text-rose-700 border-rose-200"
                            }`}
                          >
                            {rec.outcome === "eligible"
                              ? "Eligible"
                              : `Hold: ${rec.disqualifierReason || "safety"}`}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#330e53]">
                            <span>Inspect</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {hasMore && (
            <div className="border-t border-zinc-200 p-4 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
              >
                {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Load Older Submissions</span>
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Full Clinical Record Inspector Drawer */}
      <SubmissionDetailDrawer
        record={selectedRecord}
        currentAdmin={{
          uid: user.uid,
          email: user.email || "",
          name: user.displayName || user.email || "Clinician"
        }}
        onClose={() => setSelectedRecordId(null)}
        onSaveAdminFields={handleSaveAdminFields}
        onDeleteSubmission={handleDeleteSubmission}
      />
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  accent = false
}: {
  label: string;
  value: string;
  sub: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 ${
        accent
          ? "bg-[#faf7fc] border-[#330e53]/25"
          : "bg-white border-zinc-200"
      }`}
    >
      <p className="text-xs font-semibold text-zinc-500">{label}</p>
      <p
        className={`text-2xl sm:text-3xl font-extrabold font-mono tabular-nums mt-1 ${
          accent ? "text-[#330e53]" : "text-zinc-950"
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] text-zinc-500 mt-1">{sub}</p>
    </div>
  );
}
