/** Inflation: market vs real rates, actual vs real dollars, differential escalation. */
import { assertFinite, assertPeriods, assertRate, EcoError } from "./core";

/** Market (combined) rate from real rate and inflation: i = i' + f + i'f. */
export function marketRate(real: number, f: number): number {
  assertRate(real, "Real rate"); assertRate(f, "Inflation rate");
  return (1 + real) * (1 + f) - 1;
}
/** Real (inflation-free) rate from market rate: i' = (1 + i)/(1 + f) − 1. */
export function realRate(market: number, f: number): number {
  assertRate(market, "Market rate"); assertRate(f, "Inflation rate");
  return (1 + market) / (1 + f) - 1;
}
/** Convert an actual (then-current) dollar amount at period n into real (base-year) dollars. */
export function toReal(actual: number, f: number, n: number): number {
  assertFinite(actual, "Amount"); assertRate(f, "Inflation rate"); assertPeriods(n);
  return actual / Math.pow(1 + f, n);
}
export function toActual(real: number, f: number, n: number): number {
  assertFinite(real, "Amount"); assertRate(f, "Inflation rate"); assertPeriods(n);
  return real * Math.pow(1 + f, n);
}
/** Purchasing power of one dollar after n periods of inflation f. */
export const purchasingPower = (f: number, n: number) => toReal(1, f, n);

/** Escalate a base-year (real) amount at a specific rate e (differential inflation). */
export function escalate(base: number, e: number, n: number): number {
  assertFinite(base, "Base amount"); assertRate(e, "Escalation rate"); assertPeriods(n);
  return base * Math.pow(1 + e, n);
}

/** Convert a whole actual-dollar series to real dollars. */
export function seriesToReal(actual: number[], f: number): number[] {
  return actual.map((a, n) => toReal(a, f, n));
}
export function seriesToActual(real: number[], f: number): number[] {
  return real.map((r, n) => toActual(r, f, n));
}

/**
 * After-tax real rate check helper: an actual-dollar series discounted at the
 * market rate and the matching real-dollar series discounted at the real rate
 * give the same present worth. Returns both for consistency tests and display.
 */
export function consistencyCheck(actual: number[], market: number, f: number) {
  const real = seriesToReal(actual, f);
  const ir = realRate(market, f);
  const pwActual = actual.reduce((s, a, n) => s + a / Math.pow(1 + market, n), 0);
  const pwReal = real.reduce((s, r, n) => s + r / Math.pow(1 + ir, n), 0);
  if (!Number.isFinite(pwActual) || !Number.isFinite(pwReal)) throw new EcoError("Present worth is not finite.");
  return { real, realRate: ir, pwActual, pwReal };
}
