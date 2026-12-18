import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, ArrowRight, Lock } from "lucide-react";
import { BRAND_CONFIG } from "../config";

interface IntakePopupProps {
  onOpenIntake?: () => void;
}

let popupShownThisLoad = false;

export default function IntakePopup({ onOpenIntake }: IntakePopupProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (popupShownThisLoad) return;

    const openCompulsory = () => {
      if (popupShownThisLoad) return;
      popupShownThisLoad = true;
      setIsOpen(true);
    };

    const timer = window.setTimeout(openCompulsory, 4500);

    const handleScroll = () => {
      if (window.scrollY >= 120) {
        openCompulsory();
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isOpen]);

  const handleDismiss = () => {
    popupShownThisLoad = true;
    setIsOpen(false);
  };

  const handleStartQuiz = () => {
    handleDismiss();
    onOpenIntake?.();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="intake-popup-heading"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleDismiss}
            className="absolute inset-0 bg-zinc-950/60 backdrop-blur-[3px] cursor-pointer"
          />

          {/* Editorial Clinical Split Card */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl bg-white border border-zinc-200 rounded-3xl overflow-hidden shadow-[0_32px_90px_rgba(22,4,38,0.28)] grid grid-cols-1 md:grid-cols-12"
          >
            {/* Left Clinical Plum Column */}
            <div className="md:col-span-5 bg-[#330e53] text-white p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <img
                  src={BRAND_CONFIG.logoUrl}
                  alt="Lumina Wellness"
                  className="h-9 w-auto object-contain"
                  referrerPolicy="no-referrer"
                />

                <div className="space-y-1">
                  <p className="text-3xl font-extrabold font-mono tabular-nums tracking-tight">
                    2 min
                  </p>
                  <p className="text-xs text-purple-200">
                    Medical eligibility screening
                  </p>
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-white/15">
                {[
                  "Share your goals & health history",
                  "See your BMI readout immediately",
                  "Chat free with our medical team"
                ].map((stepText, idx) => (
                  <div key={stepText} className="flex items-start gap-2.5 text-xs">
                    <span className="w-5 h-5 rounded-full bg-white/15 text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="text-purple-100/95 leading-snug pt-0.5">
                      {stepText}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Editorial Content Column */}
            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between relative bg-white">
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Close intake popup"
                className="absolute top-5 right-5 w-9 h-9 rounded-full border border-zinc-200 bg-white hover:bg-zinc-100 flex items-center justify-center text-zinc-500 hover:text-zinc-900 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="space-y-3.5 pr-8 pt-1">
                <p className="text-xs font-semibold text-[#330e53]">
                  Lumina Clinical Intake
                </p>

                <h3
                  id="intake-popup-heading"
                  className="text-2xl sm:text-[28px] font-extrabold text-zinc-950 tracking-tight leading-[1.15]"
                >
                  See if you&apos;re a{" "}
                  <em
                    className="italic font-semibold text-[#330e53]"
                    style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                  >
                    good fit
                  </em>{" "}
                  for treatment.
                </h3>

                <p className="text-sm text-zinc-600 leading-relaxed">
                  Before starting any programme, our medical team reviews your goals, BMI, and health history so they can guide you safely.
                </p>
              </div>

              <div className="space-y-3 pt-6 mt-6 border-t border-zinc-100">
                <button
                  type="button"
                  id="popup-intake-form-btn"
                  onClick={handleStartQuiz}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full text-sm font-bold text-white bg-[#330e53] hover:bg-[#43146d] active:scale-[0.99] transition-all cursor-pointer"
                >
                  <span>Start Clinical Intake</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <Lock className="w-3 h-3 text-[#330e53]" />
                    <span>Private &amp; no obligation</span>
                  </span>

                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer"
                  >
                    Maybe later
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
