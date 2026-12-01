import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

// تشفير أرقام الهوية على مستوى الحقل. المفتاح في الخادم فقط، وقاعدة البيانات لا ترى النص الأصلي.
// صيغة المخزن: [1 بايت إصدار][12 بايت IV][16 بايت وسم المصادقة][النص المشفر]
const VERSION = 1;

export function normalizeNationalId(raw: string) {
  const ascii = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "");
  if (!/^[12]\d{9}$/.test(ascii)) throw new Error("invalid_national_id");
  return ascii;
}

export function encryptPII(plain: string, keyB64: string): Buffer {
  const key = Buffer.from(keyB64, "base64");
  if (key.length !== 32) throw new Error("bad_key");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), enc]);
}

export function decryptPII(blob: Buffer, keyB64: string): string {
  if (blob[0] !== VERSION) throw new Error("unknown_version");
  const key = Buffer.from(keyB64, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, blob.subarray(1, 13));
  decipher.setAuthTag(blob.subarray(13, 29));
  return Buffer.concat([decipher.update(blob.subarray(29)), decipher.final()]).toString("utf8");
}

/** Stable keyed hash for duplicate detection and exact lookup without decrypting. */
export function hashPII(plain: string, hmacKeyB64: string) {
  return createHmac("sha256", Buffer.from(hmacKeyB64, "base64")).update(plain).digest("hex");
}

export function maskNationalId(last4: string | null | undefined) {
  return last4 ? `••••••${last4}` : "—";
}

/** Everything the parties table needs from a raw national ID. */
export function protectNationalId(raw: string, keys: { enc: string; hmac: string }) {
  const id = normalizeNationalId(raw);
  return {
    national_id_enc: encryptPII(id, keys.enc),
    national_id_hash: hashPII(id, keys.hmac),
    national_id_last4: id.slice(-4),
  };
}
