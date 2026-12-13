"use client";

import { useEffect, useState } from "react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useSuaraBumiStore } from "@/store/useSuaraBumiStore";

export default function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  useEffect(() => {
    onlineManager.setOnline(navigator.onLine);
  }, []);

  const reducedMotion = useSuaraBumiStore((s) => s.accessibility.reducedMotion);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
        {children}
      </MotionConfig>
    </QueryClientProvider>
  );
}
