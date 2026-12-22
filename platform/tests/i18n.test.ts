import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  LOCALES,
  createTranslator,
  isLocale,
  missingKeys,
  normalizeLocale,
  translate,
} from "@/lib/i18n/core";
import { dictionaries } from "@/lib/i18n/dictionaries";

describe("i18n core", () => {
  it("normalizes locales and falls back to the default", () => {
    expect(normalizeLocale("vi-VN")).toBe("vi");
    expect(normalizeLocale("en_US")).toBe("en");
    expect(normalizeLocale("fr")).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale(undefined)).toBe(DEFAULT_LOCALE);
    expect(isLocale("vi")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("interpolates variables and falls back to English", () => {
    const en = { greeting: "Hello {name}" };
    const vi = { greeting: "Xin chào {name}" };
    expect(translate(vi, "greeting", { name: "An" })).toBe("Xin chào An");
    expect(translate({}, "greeting", { name: "An" }, en)).toBe("Hello An");
    expect(translate({}, "missing.key")).toBe("missing.key");
  });

  it("creates translators and reports missing keys", () => {
    const t = createTranslator({ a: "A" }, { a: "A", b: "B" });
    expect(t("a")).toBe("A");
    expect(t("b")).toBe("B");
    expect(missingKeys({ a: "A" }, { a: "A", b: "B" })).toEqual(["b"]);
  });
});

describe("dictionaries", () => {
  it("keeps every locale complete against English", () => {
    const reference = dictionaries.en;
    for (const locale of LOCALES) {
      expect(missingKeys(dictionaries[locale], reference)).toEqual([]);
    }
  });
});
