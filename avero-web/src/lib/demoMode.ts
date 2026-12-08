/**
 * Centralized demo-mode flag controlled by NEXT_PUBLIC_DEMO_MODE.
 * Keeping this in one helper allows toggling relaxed presentation validation
 * and demo review controls cleanly from a single environment setting.
 */
export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

/** Dynamic reader useful in server/runtime tests when env changes between assertions. */
export function checkIsDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}
