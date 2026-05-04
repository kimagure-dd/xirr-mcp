export interface CashFlow {
  date: Date;
  amount: number;
}

export interface XirrInput {
  cashFlows: CashFlow[];
  currentValue: number;
  valuationDate: Date;
}

export interface XirrResult {
  monthlyRate: number;
  annualRate: number;
  totalInvestment: number;
  totalGain: number;
  gainRate: number;
  converged: boolean;
}

const DAYS_PER_MONTH = 365.25 / 12;
const CONVERGENCE_THRESHOLD = 1e-7;
const NEWTON_MAX_ITERATIONS = 100;
const BISECTION_MAX_ITERATIONS = 200;
const BISECTION_LOWER_BOUND = -0.99;
const BISECTION_UPPER_BOUND = 1.0;

function toElapsedMonths(from: Date, to: Date): number {
  return (
    (to.getTime() - from.getTime()) / (DAYS_PER_MONTH * 24 * 60 * 60 * 1000)
  );
}

function xirrNpv(
  rate: number,
  amounts: number[],
  elapsedMonths: number[],
): number {
  let npv = 0;
  for (let i = 0; i < amounts.length; i++) {
    npv += amounts[i] / Math.pow(1 + rate, elapsedMonths[i]);
  }
  return npv;
}

function xirrNpvDerivative(
  rate: number,
  amounts: number[],
  elapsedMonths: number[],
): number {
  let derivative = 0;
  for (let i = 0; i < amounts.length; i++) {
    derivative +=
      (-elapsedMonths[i] * amounts[i]) /
      Math.pow(1 + rate, elapsedMonths[i] + 1);
  }
  return derivative;
}

function solveXirrNewton(
  amounts: number[],
  elapsedMonths: number[],
): number | null {
  let rate = 0.01;
  for (let i = 0; i < NEWTON_MAX_ITERATIONS; i++) {
    const npv = xirrNpv(rate, amounts, elapsedMonths);
    if (Math.abs(npv) < CONVERGENCE_THRESHOLD) return rate;
    const derivative = xirrNpvDerivative(rate, amounts, elapsedMonths);
    if (derivative === 0) return null;
    rate = rate - npv / derivative;
  }
  return null;
}

function solveXirrBisection(
  amounts: number[],
  elapsedMonths: number[],
): number | null {
  let low = BISECTION_LOWER_BOUND;
  let high = BISECTION_UPPER_BOUND;
  for (let i = 0; i < BISECTION_MAX_ITERATIONS; i++) {
    const mid = (low + high) / 2;
    const npv = xirrNpv(mid, amounts, elapsedMonths);
    if (Math.abs(npv) < CONVERGENCE_THRESHOLD) return mid;
    if (npv * xirrNpv(low, amounts, elapsedMonths) < 0) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return (low + high) / 2;
}

export function calculateXirr(input: XirrInput): XirrResult {
  const { cashFlows, currentValue, valuationDate } = input;

  if (cashFlows.length === 0) {
    throw new Error('cashFlows must not be empty');
  }

  const baseDate = cashFlows[0].date;

  const amounts = cashFlows.map((cf) => cf.amount);
  amounts.push(-currentValue);

  const months = cashFlows.map((cf) => toElapsedMonths(baseDate, cf.date));
  months.push(toElapsedMonths(baseDate, valuationDate));

  const solved =
    solveXirrNewton(amounts, months) ?? solveXirrBisection(amounts, months);
  const converged = solved !== null;
  const monthlyRate = solved ?? 0;

  const annualRate = (Math.pow(1 + monthlyRate, 12) - 1) * 100;
  const totalInvestment = cashFlows.reduce((sum, cf) => sum + cf.amount, 0);
  const totalGain = currentValue - totalInvestment;
  const gainRate =
    totalInvestment !== 0 ? (totalGain / totalInvestment) * 100 : 0;

  return {
    monthlyRate: monthlyRate * 100,
    annualRate,
    totalInvestment,
    totalGain,
    gainRate,
    converged,
  };
}
