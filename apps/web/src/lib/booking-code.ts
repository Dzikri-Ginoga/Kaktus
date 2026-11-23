/**
 * Booking Code generation utility.
 * Generates human-friendly, uppercase alphanumeric booking identifiers (e.g., "BK-7K9M2").
 * Omits ambiguous characters: 0, O, 1, I, L.
 */

import { randomBytes } from "crypto";

const SAFE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/**
 * Generates a unique, non-guessable booking code with prefix.
 * @param length Length of the random suffix (default 5, e.g., BK-A8F2K)
 */
export function generateBookingCode(length: number = 5): string {
  const bytes = randomBytes(length);
  let suffix = "";

  for (let i = 0; i < length; i++) {
    const randomIndex = bytes[i] % SAFE_ALPHABET.length;
    suffix += SAFE_ALPHABET[randomIndex];
  }

  return `BK-${suffix}`;
}

/**
 * Generates an invoice number in the format INV-YYYYMM-XXXX.
 * @param date Reference date (defaults to now)
 */
export function generateInvoiceNumber(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const bytes = randomBytes(4);
  let randomHex = "";
  for (let i = 0; i < 4; i++) {
    randomHex += SAFE_ALPHABET[bytes[i] % SAFE_ALPHABET.length];
  }
  return `INV-${year}${month}-${randomHex}`;
}
