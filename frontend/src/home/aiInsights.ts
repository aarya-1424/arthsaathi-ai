import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { DashboardAction, Insight } from "./dashboard";

/**
 * AI-written insights. They are optional: Home always shows the server's plain-rule insights first,
 * and swaps in the AI ones only when the answer is "ready". Any problem here is silent, never an error screen.
 */
export type AiInsights =
  | { status: "off"; decided: boolean; available: boolean } // the person has not turned AI on
  | { status: "ready"; insights: Insight[]; actions: DashboardAction[] }
  | { status: "empty" | "limit" | "unavailable" };

export type AiSettings = { enabled: boolean; decided: boolean; available: boolean };

const UNAVAILABLE: AiInsights = { status: "unavailable" };
const inFlight = new Map<string, Promise<AiInsights>>();

function tidy(body: unknown): AiInsights {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return UNAVAILABLE;
  if (b.status === "off") return { status: "off", decided: b.decided === true, available: b.available === true };
  if (b.status === "ready" && Array.isArray(b.insights) && Array.isArray(b.actions)) {
    return { status: "ready", insights: b.insights as Insight[], actions: b.actions as DashboardAction[] };
  }
  if (b.status === "empty" || b.status === "limit") return { status: b.status };
  return UNAVAILABLE;
}

/** Never fails: if anything goes wrong the answer is "unavailable" and the page keeps its own insights. */
export function fetchAiInsights(month: string): Promise<AiInsights> {
  const running = inFlight.get(month);
  if (running) return running;
  const request = api<unknown>(`/dashboard/ai?month=${month}`)
    .then(tidy, () => UNAVAILABLE)
    .finally(() => inFlight.delete(month));
  inFlight.set(month, request);
  return request;
}

export function fetchAiSettings(): Promise<AiSettings> {
  return api<AiSettings>("/ai/settings");
}

const listeners = new Set<() => void>();

/** Saves the person's choice, then tells every part of the screen that shows AI text to reload. */
export async function saveAiSettings(enabled: boolean): Promise<AiSettings> {
  const saved = await api<AiSettings>("/ai/settings", { method: "PUT", body: { enabled } });
  inFlight.clear();
  listeners.forEach((l) => l());
  return saved;
}

/** The AI insights for a month. null while loading. Reloads by itself when the person changes the setting. */
export function useAiInsights(month: string): AiInsights | null {
  const [ai, setAi] = useState<AiInsights | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => void fetchAiInsights(month).then((r) => alive && setAi(r));
    const reload = () => {
      setAi(null);
      load();
    };
    load();
    listeners.add(reload);
    return () => {
      alive = false;
      listeners.delete(reload);
    };
  }, [month]);
  return ai;
}

/** True when there are AI insights that should replace the plain-rule ones. */
export function aiReady(ai: AiInsights | null): ai is Extract<AiInsights, { status: "ready" }> {
  return ai?.status === "ready" && ai.insights.length > 0;
}
