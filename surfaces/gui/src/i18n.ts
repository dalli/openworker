// UI language: English / Korean / Auto-as-system. The preference lives in localStorage only —
// it's per-device (like the theme), and the UI must render in the right language before the
// sidecar is even reachable, so it can't wait on a server round-trip.
//
// Deliberately dependency-free: this is a dot-notation lookup over two static JSON bundles with
// {{var}} interpolation. Both locales ship in the main chunk (a few KB each), so there is no
// async load and no flash of untranslated text.
//
// Missing keys fall back to English, then to the key itself — a half-translated locale renders
// as English, never as blank UI. Run `npm test` to catch ko.json drifting from en.json.
import { useEffect, useState } from "react";

import en from "./locales/en.json";
import ko from "./locales/ko.json";

export type Lang = "en" | "ko";
export type LangPref = Lang | "auto";

/** Locales offered in the settings picker, in display order. */
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "ko", label: "한국어" },
];

type Bundle = Record<string, unknown>;

const BUNDLES: Record<Lang, Bundle> = { en, ko };

const KEY = "openwork-lang";
const PREF_EVENT = "openwork:lang-pref";

export function getLangPref(): LangPref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "en" || v === "ko" ? v : "auto";
  } catch {
    return "auto";
  }
}

/** The system language, narrowed to a locale we actually ship (anything else reads as English). */
function systemLang(): Lang {
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    // Match on the primary subtag so ko-KR, ko-Kore-KR etc. all resolve to ko.
    const base = String(tag || "").toLowerCase().split("-")[0];
    if (base === "ko") return "ko";
    if (base === "en") return "en";
  }
  return "en";
}

/** The locale actually in effect right now — the stored pref, or the system language in auto. */
export function getLang(): Lang {
  const pref = getLangPref();
  return pref === "auto" ? systemLang() : pref;
}

function apply(lang: Lang) {
  // Keeps `:lang()` CSS, hyphenation and screen readers honest.
  document.documentElement.lang = lang;
}

export function setLangPref(pref: LangPref) {
  try {
    if (pref === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    /* private mode etc. — still applies for this session */
  }
  apply(getLang());
  window.dispatchEvent(new CustomEvent(PREF_EVENT));
}

/** Call once at startup: applies the stored pref and follows the OS language while in auto. */
export function initI18n() {
  apply(getLang());
}

function lookup(bundle: Bundle, key: string): string | undefined {
  let node: unknown = bundle;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Bundle)[part];
  }
  return typeof node === "string" ? node : undefined;
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (whole, name: string) =>
    // An unsupplied placeholder stays literal rather than becoming "undefined" — it reads as a
    // bug in the copy, which is what it is, instead of silently lying to the user.
    name in vars ? String(vars[name]) : whole,
  );
}

/**
 * Translate `key` into `lang`, filling {{placeholders}} from `vars`.
 * Falls back to English, then to the key itself.
 */
export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const hit = lookup(BUNDLES[lang], key) ?? lookup(BUNDLES.en, key) ?? key;
  return interpolate(hit, vars);
}

export type TFn = (key: string, vars?: Record<string, string | number>) => string;

/** Module-scope translate for code outside React (event handlers, non-component helpers). */
export const t: TFn = (key, vars) => translate(getLang(), key, vars);

/**
 * The component-facing hook — re-renders when the language changes, so a switch in Settings
 * repaints the whole app without a reload.
 */
export function useT(): TFn {
  const lang = useLang();
  return (key, vars) => translate(lang, key, vars);
}

/** The active locale, kept in sync if the pref changes elsewhere. */
export function useLang(): Lang {
  const [lang, setLang] = useState<Lang>(getLang);
  useEffect(() => {
    const sync = () => setLang(getLang());
    window.addEventListener(PREF_EVENT, sync);
    return () => window.removeEventListener(PREF_EVENT, sync);
  }, []);
  return lang;
}

/** The settings control's hook — mirrors useThemePref. */
export function useLangPref(): [LangPref, (p: LangPref) => void] {
  const [pref, setPref] = useState<LangPref>(getLangPref);
  useEffect(() => {
    const sync = () => setPref(getLangPref());
    window.addEventListener(PREF_EVENT, sync);
    return () => window.removeEventListener(PREF_EVENT, sync);
  }, []);
  return [pref, setLangPref];
}
