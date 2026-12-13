/**
 * Phone number normalization utilities for Indonesian phone numbers.
 * Supports matching across 08..., 628..., +628..., and formatted inputs.
 */

export function sanitizePhoneInput(rawPhone: string): string {
  return rawPhone.replace(/[^0-9+]/g, "").trim();
}

/**
 * Generates normalized candidate representations of a phone number for DB lookup.
 * Example: "+62 812-3456-789" -> ["+628123456789", "628123456789", "08123456789"]
 */
export function normalizePhoneForRateLimit(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length > 1)
    return `62${digits.slice(1)}`;
  if (digits.startsWith("62") && digits.length > 2) return digits;
  if (digits.startsWith("8") && digits.length >= 8) return `62${digits}`;
  return digits;
}

export function getPhoneLookupCandidates(rawPhone: string): string[] {
  const trimmed = rawPhone.trim();
  if (!trimmed) return [];

  const sanitized = sanitizePhoneInput(trimmed);
  const digitsOnly = sanitized.replace(/\D/g, "");
  const candidates = new Set<string>([trimmed]);

  if (sanitized) candidates.add(sanitized);
  if (digitsOnly) candidates.add(digitsOnly);

  if (digitsOnly.startsWith("0") && digitsOnly.length > 1) {
    const rest = digitsOnly.slice(1);
    candidates.add(`62${rest}`);
    candidates.add(`+62${rest}`);
  } else if (digitsOnly.startsWith("62") && digitsOnly.length > 2) {
    const rest = digitsOnly.slice(2);
    candidates.add(`0${rest}`);
    candidates.add(`+${digitsOnly}`);
  } else if (digitsOnly.startsWith("8") && digitsOnly.length >= 8) {
    candidates.add(`0${digitsOnly}`);
    candidates.add(`62${digitsOnly}`);
    candidates.add(`+62${digitsOnly}`);
  }

  return Array.from(candidates);
}
