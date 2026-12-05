import { getLang, t } from "../i18n";
import { supabase } from "./supabase";

/**
 * Where our server lives. Empty while developing (the dev server forwards /api to localhost:8000).
 * On the live site this is the Render address, set as VITE_API_URL in Vercel.
 */
export const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  fields: string[];
  constructor(status: number, message: string, fields: string[] = []) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

type Handler = (path: string, init: { method: string; body?: unknown }) => Promise<Response>;
let override: Handler | null = null;

/**
 * The demo answers every call itself, in the browser, from sample data. While it is set,
 * nothing is sent to our server and no login is used.
 */
export function setApiOverride(handler: Handler | null) {
  override = handler;
}

/** Calls our own server with the user's login token. Turns every failure into a friendly ApiError. */
export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  if (override) {
    res = await override(`/api${path}`, { method: options.method ?? "GET", body: options.body });
    return handle<T>(res);
  }
  const { data } = await supabase.auth.getSession();
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
        "X-Lang": getLang(), // the server answers in the same language
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, t("Could not reach ArthSaathi. Please check your internet and try again."));
  }
  return handle<T>(res);
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = t("Something went wrong. Please try again.");
    let fields: string[] = [];
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
      if (Array.isArray(body.fields)) fields = body.fields;
    } catch {
      /* keep the default message */
    }
    throw new ApiError(res.status, detail, fields);
  }
  // 204 means "done, nothing to send back" (for example after a delete).
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
