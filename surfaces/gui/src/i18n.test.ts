import { afterEach, describe, expect, it } from "vitest";
import en from "./locales/en.json";
import ko from "./locales/ko.json";
import { getLang, getLangPref, setLangPref, translate } from "./i18n";

// Every leaf key present in one bundle must exist in the other — a missing translation should
// fall back to English at runtime (translate() already does that), but a key silently absent
// from ko.json would otherwise ship unnoticed until a Korean user hits it.
function leafKeys(node: unknown, prefix = ""): string[] {
  if (typeof node === "string") return [prefix];
  if (node && typeof node === "object") {
    return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) =>
      leafKeys(v, prefix ? `${prefix}.${k}` : k),
    );
  }
  return [];
}

describe("i18n", () => {
  afterEach(() => {
    localStorage.removeItem("openwork-lang");
  });

  it("en and ko bundles expose exactly the same keys", () => {
    const enKeys = leafKeys(en).sort();
    const koKeys = leafKeys(ko).sort();
    expect(koKeys).toEqual(enKeys);
  });

  it("translates a plain key", () => {
    expect(translate("en", "common.save")).toBe("Save");
    expect(translate("ko", "common.save")).toBe("저장");
  });

  it("interpolates {{vars}}", () => {
    expect(translate("en", "sidebar.badge.attention", { n: 3 })).toBe("3 awaiting your attention");
    expect(translate("ko", "app.notice.error", { error: "boom" })).toBe("오류: boom");
  });

  it("leaves an unsupplied placeholder literal instead of stringifying undefined", () => {
    expect(translate("en", "common.save", {})).toBe("Save");
    expect(translate("en", "sidebar.badge.attention")).toBe("{{n}} awaiting your attention");
  });

  it("falls back to English for a key missing in the target locale, then to the key itself", () => {
    expect(translate("ko", "no.such.key" as any)).toBe("no.such.key");
  });

  it("persists and reads back an explicit language preference", () => {
    setLangPref("ko");
    expect(getLangPref()).toBe("ko");
    expect(getLang()).toBe("ko");

    setLangPref("auto");
    expect(getLangPref()).toBe("auto");
  });
});
