#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { calculateXirr, type CashFlow } from './xirr.js';
import { mapRakutenCsv } from './parsers/rakuten.js';

const PACKAGE_NAME = '@kimagure-dd/xirr-mcp';
const PACKAGE_VERSION = '0.1.0';

const CashFlowSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be in YYYY-MM-DD format'),
  amount: z
    .number()
    .describe(
      'Positive for investment (buy), negative for withdrawal (sell). Unit is the currency of currentValue.',
    ),
});

const CalculateXirrInputSchema = z.object({
  cashFlows: z
    .array(CashFlowSchema)
    .min(1, 'cashFlows must contain at least one entry'),
  currentValue: z
    .number()
    .describe('Current valuation of the portfolio in the same currency as cashFlows.'),
  valuationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'valuationDate must be in YYYY-MM-DD format'),
});

const ParseRakutenCsvInputSchema = z.object({
  csvContent: z
    .string()
    .min(1, 'csvContent must not be empty')
    .describe(
      'Raw CSV text exported from Rakuten Securities. Headers must include 約定日, 取引, ファンド名, 受渡金額/(ポイント利用)[円].',
    ),
});

function toDate(yyyymmdd: string): Date {
  return new Date(`${yyyymmdd}T00:00:00Z`);
}

function handleCalculateXirr(args: unknown): string {
  const parsed = CalculateXirrInputSchema.parse(args);

  const cashFlows: CashFlow[] = parsed.cashFlows.map((cf) => ({
    date: toDate(cf.date),
    amount: cf.amount,
  }));

  const result = calculateXirr({
    cashFlows,
    currentValue: parsed.currentValue,
    valuationDate: toDate(parsed.valuationDate),
  });

  return JSON.stringify(
    {
      annualRate: result.annualRate,
      annualRateFormatted: `${result.annualRate.toFixed(2)}%`,
      monthlyRate: result.monthlyRate,
      totalInvestment: result.totalInvestment,
      currentValue: parsed.currentValue,
      totalGain: result.totalGain,
      gainRate: result.gainRate,
      gainRateFormatted: `${result.gainRate.toFixed(2)}%`,
      converged: result.converged,
      cashFlowCount: cashFlows.length,
      valuationDate: parsed.valuationDate,
    },
    null,
    2,
  );
}

function handleParseRakutenCsv(args: unknown): string {
  const parsed = ParseRakutenCsvInputSchema.parse(args);
  const result = mapRakutenCsv(parsed.csvContent);

  if (!result.ok) {
    return JSON.stringify(
      {
        ok: false,
        error: result.error,
      },
      null,
      2,
    );
  }

  const totalAmount = result.rows.reduce((sum, r) => sum + r.amount, 0);

  return JSON.stringify(
    {
      ok: true,
      rowCount: result.rows.length,
      totalAmount,
      cashFlows: result.rows.map((r) => ({
        date: r.date,
        amount: r.amount,
        transactionType: r.transactionType,
        fundName: r.fundName,
      })),
      warnings: result.warnings,
    },
    null,
    2,
  );
}

async function main(): Promise<void> {
  const server = new Server(
    {
      name: PACKAGE_NAME,
      version: PACKAGE_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'calculate_xirr',
        description:
          'Calculate XIRR (Extended Internal Rate of Return) from a series of dated cash flows and a current portfolio valuation. Returns annualized rate, monthly rate, total gain, and convergence status. Useful for measuring actual investment performance accounting for irregular contributions and withdrawals.',
        inputSchema: {
          type: 'object',
          properties: {
            cashFlows: {
              type: 'array',
              description:
                'List of cash flows. Use positive amounts for investments (buy), negative for withdrawals (sell).',
              items: {
                type: 'object',
                properties: {
                  date: {
                    type: 'string',
                    pattern: '^\\d{4}-\\d{2}-\\d{2}$',
                    description: 'Date of the cash flow in YYYY-MM-DD format.',
                  },
                  amount: {
                    type: 'number',
                    description:
                      'Cash flow amount. Positive = invested, Negative = withdrawn.',
                  },
                },
                required: ['date', 'amount'],
              },
              minItems: 1,
            },
            currentValue: {
              type: 'number',
              description:
                'Current valuation of the portfolio at valuationDate.',
            },
            valuationDate: {
              type: 'string',
              pattern: '^\\d{4}-\\d{2}-\\d{2}$',
              description: 'Date of the current valuation in YYYY-MM-DD format.',
            },
          },
          required: ['cashFlows', 'currentValue', 'valuationDate'],
        },
      },
      {
        name: 'parse_rakuten_csv',
        description:
          'Parse a Rakuten Securities transaction CSV (取引履歴) and convert it into a normalized cash flow list. Handles 買付/売却 transaction types automatically. The output can be fed directly into calculate_xirr.',
        inputSchema: {
          type: 'object',
          properties: {
            csvContent: {
              type: 'string',
              description:
                'Raw CSV text exported from Rakuten Securities. Note: Rakuten exports are typically Shift_JIS encoded; decode to UTF-8 before passing.',
            },
          },
          required: ['csvContent'],
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      let text: string;
      switch (name) {
        case 'calculate_xirr':
          text = handleCalculateXirr(args);
          break;
        case 'parse_rakuten_csv':
          text = handleParseRakutenCsv(args);
          break;
        default:
          throw new Error(`Unknown tool: ${name}`);
      }

      return {
        content: [
          {
            type: 'text',
            text,
          },
        ],
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ok: false, error: message }, null, 2),
          },
        ],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('xirr-mcp fatal error:', err);
  process.exit(1);
});
