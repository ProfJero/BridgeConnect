"use client";

import { createContext, useContext } from "react";

import { DEFAULT_LIMITS, type PublicLimits } from "@/lib/limits";

const LimitsContext = createContext<PublicLimits>(DEFAULT_LIMITS);

export function LimitsProvider({ value, children }: { value: PublicLimits; children: React.ReactNode }) {
  return <LimitsContext.Provider value={value}>{children}</LimitsContext.Provider>;
}

/** Upload and posting limits set by administrators. */
export function useLimits(): PublicLimits {
  return useContext(LimitsContext);
}
