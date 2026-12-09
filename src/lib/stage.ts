// Suggests a lifecycle stage when the stage set by hand no longer matches the account. Pure.
import { daysBetween, type Band } from "./health";

export function suggestStage(a: { stage: string; band: Band | null; contractStart: string | null; today: string }): string | null {
  if (a.stage === "Churned" || !a.band) return null;
  const age = a.contractStart ? daysBetween(a.contractStart, a.today) : null;
  const settled = age !== null && age > 400 ? "Mature" : "Adoption";
  if (a.band === "red" && a.stage !== "At risk") return "At risk";
  if (a.stage === "At risk" && a.band === "green") return settled;
  if (a.stage === "Onboarding" && age !== null && age > 90) return a.band === "red" ? "At risk" : settled;
  if (a.stage === "Adoption" && age !== null && age > 400 && a.band === "green") return "Mature";
  return null;
}
