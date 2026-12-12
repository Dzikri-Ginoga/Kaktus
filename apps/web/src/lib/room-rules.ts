/**
 * Aturan kombinasi ruangan Kaktus Coffee Place.
 * Dipakai bersama oleh UI (client) dan validasi server.
 */

export const VALID_ROOM_COMBINATIONS: ReadonlyArray<readonly string[]> = [
  ["gkr"],
  ["saguaro"],
  ["parodia"],
  ["opuntia"],
  ["saguaro", "parodia"],
  ["parodia", "opuntia"],
  ["saguaro", "parodia", "opuntia"],
];

const VALID_COMBO_KEYS = new Set(
  VALID_ROOM_COMBINATIONS.map((combo) => [...combo].sort().join("+")),
);

export interface RoomCombinationValidationResult {
  valid: boolean;
  label?: string;
  error?: string;
}

/**
 * Memvalidasi apakah daftar slug ruangan membentuk kombinasi yang diizinkan:
 * - GKR berdiri sendiri, tidak bisa digabung dengan ruangan apa pun.
 * - Lantai 2 (R1 Saguaro, R2 Parodia, R3 Opuntia):
 *   - Small: R1 / R2 / R3
 *   - Medium: R1+R2 atau R2+R3
 *   - Large: R1+R2+R3
 *   - R1+R3 tanpa R2 tidak diperbolehkan.
 */
export function validateRoomCombination(
  slugs: string[],
): RoomCombinationValidationResult {
  const uniqueSlugs = Array.from(
    new Set(slugs.map((s) => s.trim().toLowerCase()).filter(Boolean)),
  );

  if (uniqueSlugs.length === 0) {
    return {
      valid: false,
      error: "Pilih minimal satu ruangan.",
    };
  }

  if (uniqueSlugs.includes("gkr") && uniqueSlugs.length > 1) {
    return {
      valid: false,
      error:
        "Grand Kaktus Room (GKR) berdiri sendiri dan tidak dapat digabung dengan ruangan lain.",
    };
  }

  const key = [...uniqueSlugs].sort().join("+");
  if (!VALID_COMBO_KEYS.has(key)) {
    if (
      uniqueSlugs.includes("saguaro") &&
      uniqueSlugs.includes("opuntia") &&
      !uniqueSlugs.includes("parodia")
    ) {
      return {
        valid: false,
        error:
          "Kombinasi R1 (Saguaro) + R3 (Opuntia) tanpa R2 (Parodia) tidak diperbolehkan karena pembatas rolling door berada di tengah.",
      };
    }

    return {
      valid: false,
      error:
        "Kombinasi ruangan tidak valid. Pilih GKR sendiri, atau Lantai 2: R1/R2/R3 (Small), R1+R2 atau R2+R3 (Medium), atau R1+R2+R3 (Large).",
    };
  }

  return {
    valid: true,
    label: getRoomCombinationLabel(uniqueSlugs),
  };
}

export function getRoomCombinationLabel(slugs: string[]): string {
  const set = new Set(slugs.map((s) => s.trim().toLowerCase()));
  if (set.has("gkr") && set.size === 1) return "Grand Kaktus Room (GKR)";
  if (
    set.size === 3 &&
    set.has("saguaro") &&
    set.has("parodia") &&
    set.has("opuntia")
  ) {
    return "Large Meeting Room (R1 + R2 + R3)";
  }
  if (set.size === 2 && set.has("saguaro") && set.has("parodia")) {
    return "Medium Meeting Room (R1 + R2)";
  }
  if (set.size === 2 && set.has("parodia") && set.has("opuntia")) {
    return "Medium Meeting Room (R2 + R3)";
  }
  if (set.size === 1 && set.has("saguaro")) return "Small — Saguaro Room (R1)";
  if (set.size === 1 && set.has("parodia")) return "Small — Parodia Room (R2)";
  if (set.size === 1 && set.has("opuntia")) return "Small — Opuntia Room (R3)";
  return slugs.join(" + ");
}
