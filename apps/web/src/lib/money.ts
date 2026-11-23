/**
 * Utility functions for currency formatting in Kaktus Coffee.
 * Currency standard: Indonesian Rupiah (IDR), stored strictly as integer.
 */

/**
 * Formats an integer amount to Indonesian Rupiah currency string.
 * @example formatRupiah(50000) => "Rp 50.000"
 */
export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Parses a currency string or raw input into an integer.
 * Strips non-digit characters.
 */
export function parseRupiahToInt(formatted: string): number {
  const cleaned = formatted.replace(/[^\d]/g, "");
  const parsed = parseInt(cleaned, 10);
  return isNaN(parsed) ? 0 : parsed;
}
