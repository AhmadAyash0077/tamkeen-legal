import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { compactMoney, daysUntil, formatGregorian, formatHijri, formatMoney } from "@/lib/format";
import { decryptPII, encryptPII, hashPII, maskNationalId, normalizeNationalId, protectNationalId } from "@/lib/pii";

const key = randomBytes(32).toString("base64");
const hmac = randomBytes(32).toString("base64");

describe("تشفير أرقام الهوية", () => {
  it("يشفر ويفك التشفير", () => {
    const blob = encryptPII("1012345678", key);
    expect(blob.toString("utf8")).not.toContain("1012345678");
    expect(decryptPII(blob, key)).toBe("1012345678");
  });

  it("كل تشفير مختلف للنص نفسه (IV عشوائي)", () => {
    expect(encryptPII("1012345678", key).equals(encryptPII("1012345678", key))).toBe(false);
  });

  it("يرفض النص المعدَّل", () => {
    const blob = encryptPII("1012345678", key);
    blob[blob.length - 1] ^= 1;
    expect(() => decryptPII(blob, key)).toThrow();
  });

  it("يرفض المفتاح الخاطئ", () => {
    expect(() => decryptPII(encryptPII("1012345678", key), randomBytes(32).toString("base64"))).toThrow();
  });

  it("البصمة ثابتة للبحث والتحقق من التكرار", () => {
    expect(hashPII("1012345678", hmac)).toBe(hashPII("1012345678", hmac));
    expect(hashPII("1012345678", hmac)).not.toBe(hashPII("1012345679", hmac));
  });

  it("يطبع الأرقام العربية ويتحقق من الصيغة", () => {
    expect(normalizeNationalId("١٠١٢٣٤٥٦٧٨")).toBe("1012345678");
    expect(normalizeNationalId("1012 345 678")).toBe("1012345678");
    expect(() => normalizeNationalId("3012345678")).toThrow("invalid_national_id");
    expect(() => normalizeNationalId("12345")).toThrow("invalid_national_id");
  });

  it("يجهز حقول الجدول ويخفي العرض", () => {
    const p = protectNationalId("2098765432", { enc: key, hmac });
    expect(p.national_id_last4).toBe("5432");
    expect(decryptPII(p.national_id_enc, key)).toBe("2098765432");
    expect(maskNationalId(p.national_id_last4)).toBe("••••••5432");
  });
});

describe("المبالغ", () => {
  it("يعرض النص العشري دون أخطاء تقريب", () => {
    expect(formatMoney("1234567.5")).toBe("1,234,567.50 ريال");
    expect(formatMoney("0.1")).toBe("0.10 ريال");
    expect(formatMoney("99999999999999.99", "SAR", "en")).toBe("99,999,999,999,999.99 SAR");
    expect(formatMoney(null)).toBe("—");
  });

  it("يرفض القيم غير الرقمية", () => {
    expect(() => formatMoney("12a")).toThrow();
  });

  it("الصيغة المختصرة للبطاقات", () => {
    expect(compactMoney("18400000")).toBe("18.4M");
    expect(compactMoney("312000")).toBe("312K");
    expect(compactMoney("2000000")).toBe("2M");
  });
});

describe("التاريخ الهجري والميلادي", () => {
  it("يعرض التاريخ بتقويم أم القرى", () => {
    // 1 رمضان 1447 = 18 فبراير 2026 حسب تقويم أم القرى
    expect(formatHijri("2026-02-18T12:00:00+03:00")).toMatch(/رمضان/);
    expect(formatHijri("2026-02-18T12:00:00+03:00")).toMatch(/1447/);
  });

  it("يعتمد توقيت الرياض", () => {
    // 22:30 بتوقيت UTC = 01:30 من اليوم التالي في الرياض
    expect(formatGregorian("2026-03-01T22:30:00Z", "en")).toMatch(/^2 March 2026$/);
  });

  it("يحسب الأيام المتبقية", () => {
    expect(daysUntil("2026-01-11T00:00:00Z", new Date("2026-01-01T00:00:00Z"))).toBe(10);
  });
});
