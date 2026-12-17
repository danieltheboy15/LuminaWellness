import { useState, useEffect, useCallback } from "react";
import Header from "./components/Header";
import Hero from "./components/Hero";
import WhoWeAre from "./components/WhoWeAre";
import Products from "./components/Products";
import HowItWorks from "./components/HowItWorks";
import WhyLumina from "./components/WhyLumina";
import SupportBeyondThePen from "./components/SupportBeyondThePen";
import HowToGetStarted from "./components/HowToGetStarted";
import PreFAQBanner from "./components/PreFAQBanner";
import FAQ from "./components/FAQ";
import FinalCTA from "./components/FinalCTA";
import Footer from "./components/Footer";
import StickyControls from "./components/StickyControls";
import IntakePopup from "./components/IntakePopup";
import IntakeQuiz from "./components/intake/IntakeQuiz";
import LuminaCMS from "./components/cms/LuminaCMS";

function isCMSActive(): boolean {
  if (typeof window === "undefined") return false;
  const cleanPath = window.location.pathname.replace(/\/+$/, "").toLowerCase();
  const params = new URLSearchParams(window.location.search);
  return (
    cleanPath === "/cms" ||
    cleanPath.endsWith("/cms") ||
    window.location.hash === "#cms" ||
    params.get("cms") === "1"
  );
}

function isIntakeHashActive(): boolean {
  if (typeof window === "undefined") return false;
  if (isCMSActive()) return false;
  const params = new URLSearchParams(window.location.search);
  return window.location.hash === "#intake" || params.get("intake") === "true";
}

function getBasePathname(): string {
  if (typeof window === "undefined") return "/";
  const cleanPath = window.location.pathname.replace(/\/+$/, "");
  if (cleanPath.toLowerCase().endsWith("/cms")) {
    const stripped = cleanPath.slice(0, -4);
    return stripped || "/";
  }
  return window.location.pathname || "/";
}

export default function App() {
  const [isCMSOpen, setIsCMSOpen] = useState<boolean>(isCMSActive);
  const [isIntakeOpen, setIsIntakeOpen] = useState<boolean>(isIntakeHashActive);

  useEffect(() => {
    const syncFromLocation = () => {
      setIsCMSOpen(isCMSActive());
      setIsIntakeOpen(isIntakeHashActive());
    };
    window.addEventListener("hashchange", syncFromLocation);
    window.addEventListener("popstate", syncFromLocation);
    return () => {
      window.removeEventListener("hashchange", syncFromLocation);
      window.removeEventListener("popstate", syncFromLocation);
    };
  }, []);

  const openIntake = useCallback(() => {
    const basePath = getBasePathname();
    const targetUrl = `${basePath}#intake`;
    if (window.location.pathname !== basePath || window.location.hash !== "#intake") {
      window.history.pushState(null, "", targetUrl);
    }
    setIsCMSOpen(false);
    setIsIntakeOpen(true);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const closeIntake = useCallback(() => {
    const basePath = getBasePathname();
    if (window.location.hash === "#intake") {
      window.history.pushState(null, "", basePath + window.location.search);
    }
    setIsIntakeOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const navigateWebsiteFromCMS = useCallback(() => {
    const basePath = getBasePathname();
    window.history.pushState(null, "", basePath);
    setIsCMSOpen(false);
    setIsIntakeOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  if (isCMSOpen) {
    return (
      <LuminaCMS
        onNavigateWebsite={navigateWebsiteFromCMS}
        onNavigateIntake={openIntake}
      />
    );
  }

  if (isIntakeOpen) {
    return <IntakeQuiz onClose={closeIntake} />;
  }

  return (
    <div className="mesh-gradient min-h-screen relative text-zinc-900 font-sans selection:bg-[#330e53]/20 selection:text-[#330e53]">
      {/* 10-second Delay Clinical Intake Form Popup */}
      <IntakePopup onOpenIntake={openIntake} />

      {/* Sticky Mobile/Desktop Actions (WhatsApp & Shop to WhatsApp) */}
      <StickyControls />

      {/* Global Header */}
      <Header />

      <main id="lumina-main-content">
        {/* Section 1: Hero (brand-first) */}
        <Hero onOpenIntake={openIntake} />

        {/* Section 2: Who We Are */}
        <WhoWeAre />

        {/* Section 3: Our Product */}
        <Products />

        {/* Section 4: How It Works */}
        <HowItWorks />

        {/* Section 5: Why Lumina */}
        <WhyLumina />

        {/* Section 6: Support Beyond the Pen */}
        <SupportBeyondThePen />

        {/* Section 7: How to Get Started */}
        <HowToGetStarted />

        {/* Featured Visual Banner */}
        <PreFAQBanner />

        {/* Section 8: FAQ */}
        <FAQ />

        {/* Section 9: Final Call to Action */}
        <FinalCTA onOpenIntake={openIntake} />
      </main>

      {/* Section 10: Footer */}
      <Footer />
    </div>
  );
}
