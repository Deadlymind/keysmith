import { generateMany, type Plan, type ReadyPlan } from "./plan";
import { cryptoRng } from "./random";

/** For tests: the plan, or a failure with its reason. */
export function ready(plan: Plan): ReadyPlan {
  if (!plan.ok) throw new Error(`expected a usable plan, got: ${plan.error}`);
  return plan;
}

export const sample = (plan: Plan, count: number): string[] => generateMany(ready(plan), count, cryptoRng);
