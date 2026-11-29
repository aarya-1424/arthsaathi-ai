import type { Goal } from "../goals/types";
import { api } from "../lib/api";
import type { MonthTotal, Summary } from "../money/types";

export type Insight = { id: string; tone: "good" | "info" | "warn"; text: string; basis: string };
export type DashboardAction = { id: string; text: string; to: string; add: boolean };

/** Everything the Home page shows. All of it is worked out on the server from the user's own data. */
export type Dashboard = {
  month: string;
  summary: Summary;
  trend: MonthTotal[];
  goals: { active: Goal[]; active_count: number; reached_count: number };
  profile: {
    monthly_income: number;
    monthly_expenses: number;
    monthly_savings: number | null;
    monthly_emi: number | null;
    emergency_fund: number | null;
  } | null;
  insights: Insight[];
  actions: DashboardAction[];
};

const inFlight = new Map<string, Promise<Dashboard>>();

/**
 * Loads the dashboard for a month. If two parts of the screen ask at the same moment
 * (the Home page and the Saathi panel), they share one request instead of sending two.
 */
export function fetchDashboard(month: string): Promise<Dashboard> {
  const running = inFlight.get(month);
  if (running) return running;
  const request = api<Dashboard>(`/dashboard?month=${month}`).finally(() => inFlight.delete(month));
  inFlight.set(month, request);
  return request;
}
