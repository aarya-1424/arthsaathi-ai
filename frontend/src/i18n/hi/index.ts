/**
 * The Hindi dictionary: English text (exactly as written in t("...")) -> Hindi.
 * Split by area so each part stays readable. See ../GLOSSARY.md for the words to use.
 */
import { APP } from "./app";
import { COMMON } from "./common";
import { DOCUMENTS } from "./documents";
import { LANDING } from "./landing";
import { MEMORY } from "./memory";
import { MONEY } from "./money";
import { PROFILE } from "./profile";
import { SCHEMES } from "./schemes";
import { UDHAAR } from "./udhaar";

export const HI: Record<string, string> = { ...COMMON, ...LANDING, ...PROFILE, ...APP, ...MONEY, ...UDHAAR, ...MEMORY, ...DOCUMENTS, ...SCHEMES };
