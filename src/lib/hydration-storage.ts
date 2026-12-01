export const DEFAULT_HYDRATION_GOAL_ML = 2500;
export const GLASS_VOLUME_ML = 250;

function goalKey(userId: string): string {
  return `takar_hydration_goal_v1_${userId}`;
}

function intakeKey(userId: string, ymd: string): string {
  return `takar_hydration_ml_v1_${userId}_${ymd}`;
}

export function readHydrationGoalMl(userId: string): number {
  if (!userId || typeof window === "undefined") return DEFAULT_HYDRATION_GOAL_ML;
  try {
    const raw = localStorage.getItem(goalKey(userId));
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1000 && parsed <= 6000) {
      return Math.round(parsed);
    }
  } catch {
    // Abaikan error localStorage
  }
  return DEFAULT_HYDRATION_GOAL_ML;
}

export function saveHydrationGoalMl(userId: string, goalMl: number): number {
  const clamped = Math.max(1000, Math.min(6000, Math.round(goalMl)));
  if (!userId || typeof window === "undefined") return clamped;
  try {
    localStorage.setItem(goalKey(userId), String(clamped));
  } catch {
    // Abaikan error localStorage
  }
  return clamped;
}

export function readDailyHydrationMl(userId: string, ymd: string): number {
  if (!userId || !ymd || typeof window === "undefined") return 1500;
  try {
    const raw = localStorage.getItem(intakeKey(userId, ymd));
    if (raw === null) return 1500; // Default 6 gelas (1.5L) sesuai tampilan awal Bento
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 10000) {
      return Math.round(parsed);
    }
  } catch {
    // Abaikan error localStorage
  }
  return 1500;
}

export function writeDailyHydrationMl(
  userId: string,
  ymd: string,
  nextMl: number
): number {
  const clamped = Math.max(0, Math.min(8000, Math.round(nextMl)));
  if (!userId || !ymd || typeof window === "undefined") return clamped;
  try {
    localStorage.setItem(intakeKey(userId, ymd), String(clamped));
  } catch {
    // Abaikan error localStorage
  }
  return clamped;
}

export function formatLiters(ml: number): string {
  const liters = ml / 1000;
  return Number.isInteger(liters) ? `${liters}.0` : liters.toFixed(1);
}
