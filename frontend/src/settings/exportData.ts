import { api } from "../lib/api";

/** Everything we hold for one person, as the server returns it from /account/export. */
export type AccountExport = {
  app: string;
  format_version: number;
  exported_at: string;
  entries: ExportEntry[];
  [key: string]: unknown;
};

export type ExportEntry = {
  kind: "income" | "expense";
  amount: number;
  occurred_on: string;
  category: string;
  description: string | null;
  notes: string | null;
};

export function fetchAccountExport(): Promise<AccountExport> {
  return api<AccountExport>("/account/export");
}

/**
 * One cell of a spreadsheet file. Quotes are doubled, and text that a spreadsheet app would run
 * as a formula (starting with = + - or @) gets a leading apostrophe so it stays plain text.
 */
function cell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** The entries as a CSV file that opens in Excel or Google Sheets. Oldest first, one row per entry. */
export function entriesCsv(entries: ExportEntry[]): string {
  const rows = entries.map((e) =>
    [e.occurred_on, e.kind === "income" ? "Received" : "Spent", e.category, e.amount, e.description, e.notes].map(cell).join(","),
  );
  // The first three bytes tell Excel the file is UTF-8, so the rupee sign and Hindi text show correctly.
  return "﻿" + ["Date,Type,Category,Amount (rupees),Description,Notes", ...rows].join("\r\n") + "\r\n";
}

/** Saves text as a file on the person's device. Nothing is uploaded anywhere. */
export function downloadFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "arthsaathi-data-2026-12-02" */
export function exportName(kind: "data" | "entries", today = new Date()): string {
  const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return `arthsaathi-${kind}-${d}`;
}
