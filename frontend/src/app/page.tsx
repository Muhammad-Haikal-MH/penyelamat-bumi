"use client";

import dynamic from "next/dynamic";
import AccessibilityWidget from "@/components/accessibility/AccessibilityWidget";
import DirectoryPortal from "@/components/directory/DirectoryPortal";
import UnifiedSidePanel from "@/components/panels/UnifiedSidePanel";
import BottomChyron from "@/components/shell/BottomChyron";
import FloatingPillNavbar from "@/components/shell/FloatingPillNavbar";

const SuaraBumiMap = dynamic(
  () => import("@/components/map/SuaraBumiMap"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#1c242e] text-slate-200 text-sm font-medium">
        Menyiapkan peta geospasial 3D...
      </div>
    ),
  }
);

export default function HomePage() {
  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#141920]">
      <main className="relative flex-1 min-h-0">
        <div className="relative w-full h-full z-0 isolate">
          <SuaraBumiMap />
        </div>

        <FloatingPillNavbar />
        <DirectoryPortal />
        <UnifiedSidePanel />
        <AccessibilityWidget />
      </main>

      <BottomChyron />
    </div>
  );
}
