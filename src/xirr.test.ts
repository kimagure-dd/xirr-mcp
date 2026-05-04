import { describe, it, expect } from 'vitest';
import { calculateXirr } from './xirr.js';

describe('calculateXirr', () => {
  it('returns expected return for a single contribution', () => {
    const result = calculateXirr({
      cashFlows: [{ date: new Date('2020-01-01'), amount: 1000000 }],
      currentValue: 1500000,
      valuationDate: new Date('2025-01-01'),
    });

    expect(result.annualRate).toBeCloseTo(8.45, 0);
    expect(result.monthlyRate).toBeGreaterThan(0);
    expect(result.totalInvestment).toBe(1000000);
    expect(result.totalGain).toBe(500000);
    expect(result.gainRate).toBeCloseTo(50, 2);
    expect(result.converged).toBe(true);
  });

  it('returns expected return for multiple contributions', () => {
    const result = calculateXirr({
      cashFlows: [
        { date: new Date('2020-01-01'), amount: 1000000 },
        { date: new Date('2021-01-01'), amount: 500000 },
        { date: new Date('2022-01-01'), amount: 500000 },
      ],
      currentValue: 2400000,
      valuationDate: new Date('2025-01-01'),
    });

    expect(result.annualRate).toBeGreaterThan(0);
    expect(result.totalInvestment).toBe(2000000);
    expect(result.totalGain).toBe(400000);
    expect(result.converged).toBe(true);
  });

  it('returns 0% when there is no gain', () => {
    const result = calculateXirr({
      cashFlows: [{ date: new Date('2020-01-01'), amount: 1000000 }],
      currentValue: 1000000,
      valuationDate: new Date('2025-01-01'),
    });

    expect(result.annualRate).toBeCloseTo(0, 1);
    expect(result.totalGain).toBe(0);
  });

  it('throws on empty cashFlows', () => {
    expect(() =>
      calculateXirr({
        cashFlows: [],
        currentValue: 1000000,
        valuationDate: new Date('2025-01-01'),
      }),
    ).toThrow('cashFlows must not be empty');
  });

  it('handles negative cash flows (partial withdrawal)', () => {
    const result = calculateXirr({
      cashFlows: [
        { date: new Date('2020-01-01'), amount: 1000000 },
        { date: new Date('2022-01-01'), amount: -200000 },
      ],
      currentValue: 1100000,
      valuationDate: new Date('2025-01-01'),
    });

    expect(result.converged).toBe(true);
    expect(result.totalInvestment).toBe(800000);
    expect(result.totalGain).toBe(300000);
  });
});
