import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { FinancialReportPayload, GeneratedReportRecord } from '../types/invoice';
import { saveFile } from './saveFile';

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function formatMoney(val: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  const abs = Math.abs(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return val < 0 ? `-${code} ${abs}` : `${code} ${abs}`;
}

function makeCell(
  text: string,
  options: { bold?: boolean; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; shading?: string } = {}
): TableCell {
  return new TableCell({
    shading: options.shading ? { fill: options.shading } : undefined,
    margins: {
      top: 100,
      bottom: 100,
      left: 140,
      right: 140,
    },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
    },
    children: [
      new Paragraph({
        alignment: options.align ?? AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: Boolean(options.bold),
            size: 20,
            font: 'Calibri',
            color: '0F172A',
          }),
        ],
      }),
    ],
  });
}

function makeSectionHeading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 320, after: 140 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 26,
        font: 'Calibri',
        color: '0F766E',
      }),
    ],
  });
}

export async function downloadReportWordDocument(
  payload: FinancialReportPayload
): Promise<GeneratedReportRecord> {
  const currency = (payload.entity.currency || 'USD').toUpperCase();
  const generatedAt = new Date().toISOString();

  const grossIncome = round2(
    payload.incomeItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
  );

  let totalDeductions = 0;
  const categoryTotals = new Map<string, number>();

  const deductionRows = payload.deductionItems.map((item) => {
    const pct = Math.min(100, Math.max(0, Number(item.deductiblePct) || 0));
    const amount = Number(item.amount) || 0;
    const deductibleAmount = round2((amount * pct) / 100);
    totalDeductions = round2(totalDeductions + deductibleAmount);
    const cat = item.category || 'Other';
    categoryTotals.set(cat, round2((categoryTotals.get(cat) ?? 0) + deductibleAmount));
    return {
      ...item,
      amount,
      pct,
      deductibleAmount,
    };
  });

  const netProfitLoss = round2(grossIncome - totalDeductions);
  const taxableIncome = Math.max(0, netProfitLoss);
  const incomeTaxAmount = round2(
    (taxableIncome * (Number(payload.taxSettings.incomeTaxRatePct) || 0)) / 100
  );
  const seTaxAmount = round2(
    (taxableIncome * (Number(payload.taxSettings.selfEmploymentTaxRatePct) || 0)) / 100
  );
  const grossEstimatedTax = round2(incomeTaxAmount + seTaxAmount);
  const credits = Math.max(0, Number(payload.taxSettings.taxCredits) || 0);
  const paid = Math.max(0, Number(payload.taxSettings.estimatedPaymentsPaid) || 0);
  const netTaxDue = round2(grossEstimatedTax - credits - paid);
  const effectiveRate =
    grossIncome > 0 ? round2((Math.max(0, grossEstimatedTax - credits) / grossIncome) * 100) : 0;

  // Section 1: Header & Entity Table
  const entityTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell('Entity / Business Name', { bold: true, shading: 'F8FAFC' }),
          makeCell(payload.entity.entityName || 'Unspecified Entity'),
          makeCell('Report Cadence', { bold: true, shading: 'F8FAFC' }),
          makeCell(payload.periodType === 'annual' ? 'Annual Report' : 'Quarterly Report'),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Entity Structure', { bold: true, shading: 'F8FAFC' }),
          makeCell(payload.entity.entityType || 'LLC'),
          makeCell('Reporting Period', { bold: true, shading: 'F8FAFC' }),
          makeCell(`${payload.periodLabel} (${payload.periodDateRange})`),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Tax ID / EIN', { bold: true, shading: 'F8FAFC' }),
          makeCell(payload.entity.taxId || 'N/A'),
          makeCell('Accounting Basis', { bold: true, shading: 'F8FAFC' }),
          makeCell(`${payload.entity.accountingBasis} · ${currency}`),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Prepared By', { bold: true, shading: 'F8FAFC' }),
          makeCell(payload.entity.preparedBy || 'Finance Team'),
          makeCell('Generated On', { bold: true, shading: 'F8FAFC' }),
          makeCell(new Date(generatedAt).toLocaleDateString('en-US', { dateStyle: 'medium' })),
        ],
      }),
    ],
  });

  // Section 2: Gross Income Table
  const incomeTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell('Revenue Source', { bold: true, shading: 'F1F5F9' }),
          makeCell('Notes', { bold: true, shading: 'F1F5F9' }),
          makeCell(`Amount (${currency})`, {
            bold: true,
            shading: 'F1F5F9',
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
      ...payload.incomeItems.map(
        (item) =>
          new TableRow({
            children: [
              makeCell(item.source || 'Revenue'),
              makeCell(item.notes || '—'),
              makeCell(formatMoney(Number(item.amount) || 0, currency), {
                align: AlignmentType.RIGHT,
              }),
            ],
          })
      ),
      new TableRow({
        children: [
          makeCell('Total Gross Income', { bold: true, shading: 'F8FAFC' }),
          makeCell('', { shading: 'F8FAFC' }),
          makeCell(formatMoney(grossIncome, currency), {
            bold: true,
            shading: 'F8FAFC',
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
    ],
  });

  // Section 3: Itemized Deductions Table
  const deductionTableRows: TableRow[] = [
    new TableRow({
      children: [
        makeCell('Category', { bold: true, shading: 'F1F5F9' }),
        makeCell('Vendor / Description', { bold: true, shading: 'F1F5F9' }),
        makeCell('Invoice #', { bold: true, shading: 'F1F5F9' }),
        makeCell('Date', { bold: true, shading: 'F1F5F9' }),
        makeCell('Amount', { bold: true, shading: 'F1F5F9', align: AlignmentType.RIGHT }),
        makeCell('Deduct %', { bold: true, shading: 'F1F5F9', align: AlignmentType.RIGHT }),
        makeCell('Deductible', { bold: true, shading: 'F1F5F9', align: AlignmentType.RIGHT }),
      ],
    }),
  ];

  if (deductionRows.length === 0) {
    deductionTableRows.push(
      new TableRow({
        children: [
          makeCell('No deductions recorded'),
          makeCell('—'),
          makeCell('—'),
          makeCell('—'),
          makeCell(formatMoney(0, currency), { align: AlignmentType.RIGHT }),
          makeCell('0%', { align: AlignmentType.RIGHT }),
          makeCell(formatMoney(0, currency), { align: AlignmentType.RIGHT }),
        ],
      })
    );
  } else {
    for (const d of deductionRows) {
      deductionTableRows.push(
        new TableRow({
          children: [
            makeCell(d.category || 'Other'),
            makeCell(d.description || 'Expense'),
            makeCell(d.invoiceNumber || '—'),
            makeCell(d.date || '—'),
            makeCell(formatMoney(d.amount, currency), { align: AlignmentType.RIGHT }),
            makeCell(`${d.pct}%`, { align: AlignmentType.RIGHT }),
            makeCell(formatMoney(d.deductibleAmount, currency), {
              align: AlignmentType.RIGHT,
            }),
          ],
        })
      );
    }
  }

  deductionTableRows.push(
    new TableRow({
      children: [
        makeCell('Total Itemized Deductions', { bold: true, shading: 'F8FAFC' }),
        makeCell(`${deductionRows.length} items`, { shading: 'F8FAFC' }),
        makeCell('', { shading: 'F8FAFC' }),
        makeCell('', { shading: 'F8FAFC' }),
        makeCell('', { shading: 'F8FAFC' }),
        makeCell('', { shading: 'F8FAFC' }),
        makeCell(formatMoney(totalDeductions, currency), {
          bold: true,
          shading: 'F8FAFC',
          align: AlignmentType.RIGHT,
        }),
      ],
    })
  );

  const deductionsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: deductionTableRows,
  });

  // Category Breakdown Table
  const categoryEntries = Array.from(categoryTotals.entries()).sort((a, b) => b[1] - a[1]);
  const categoryTable =
    categoryEntries.length > 0
      ? new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                makeCell('Expense Category', { bold: true, shading: 'F1F5F9' }),
                makeCell(`Deductible Total (${currency})`, {
                  bold: true,
                  shading: 'F1F5F9',
                  align: AlignmentType.RIGHT,
                }),
              ],
            }),
            ...categoryEntries.map(
              ([cat, amt]) =>
                new TableRow({
                  children: [
                    makeCell(cat),
                    makeCell(formatMoney(amt, currency), { align: AlignmentType.RIGHT }),
                  ],
                })
            ),
          ],
        })
      : null;

  // Section 4: Net Profit / Loss & Tax Calculations
  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell('Calculation Line', { bold: true, shading: 'F1F5F9' }),
          makeCell(`Amount (${currency})`, {
            bold: true,
            shading: 'F1F5F9',
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Total Gross Income'),
          makeCell(formatMoney(grossIncome, currency), { align: AlignmentType.RIGHT }),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Less: Total Deductible Expenses'),
          makeCell(`-${formatMoney(totalDeductions, currency)}`, {
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell(netProfitLoss >= 0 ? 'Net Profit' : 'Net Loss', {
            bold: true,
            shading: 'F8FAFC',
          }),
          makeCell(formatMoney(netProfitLoss, currency), {
            bold: true,
            shading: 'F8FAFC',
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell(`Estimated Income Tax (${payload.taxSettings.incomeTaxRatePct}%)`),
          makeCell(formatMoney(incomeTaxAmount, currency), { align: AlignmentType.RIGHT }),
        ],
      }),
      new TableRow({
        children: [
          makeCell(
            `Self-Employment / Other Tax (${payload.taxSettings.selfEmploymentTaxRatePct}%)`
          ),
          makeCell(formatMoney(seTaxAmount, currency), { align: AlignmentType.RIGHT }),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Less: Tax Credits Applied'),
          makeCell(`-${formatMoney(credits, currency)}`, { align: AlignmentType.RIGHT }),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Less: Estimated Tax Payments Already Paid'),
          makeCell(`-${formatMoney(paid, currency)}`, { align: AlignmentType.RIGHT }),
        ],
      }),
      new TableRow({
        children: [
          makeCell(
            netTaxDue >= 0 ? 'Estimated Tax Payable' : 'Estimated Tax Refund',
            { bold: true, shading: 'ECFEFF' }
          ),
          makeCell(formatMoney(netTaxDue, currency), {
            bold: true,
            shading: 'ECFEFF',
            align: AlignmentType.RIGHT,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell('Effective Tax Rate (% of Gross Income)'),
          makeCell(`${effectiveRate.toFixed(2)}%`, { align: AlignmentType.RIGHT }),
        ],
      }),
    ],
  });

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: payload.title,
          bold: true,
          size: 36,
          font: 'Calibri',
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: `${
            payload.periodType === 'annual' ? 'Annual' : 'Quarterly'
          } Financial & Tax Report · ${payload.periodLabel} (${payload.periodDateRange})`,
          size: 22,
          font: 'Calibri',
          color: '475569',
        }),
      ],
    }),
    makeSectionHeading('1. Header & Entity Details'),
    entityTable,
    makeSectionHeading('2. Gross Income'),
    incomeTable,
    makeSectionHeading('3. Itemized Deductions'),
    deductionsTable,
  ];

  if (categoryTable) {
    children.push(
      new Paragraph({
        spacing: { before: 220, after: 100 },
        children: [
          new TextRun({
            text: 'Deductions Breakdown by Category',
            bold: true,
            size: 22,
            font: 'Calibri',
            color: '334155',
          }),
        ],
      }),
      categoryTable
    );
  }

  children.push(
    makeSectionHeading('4. Net Profit / Loss & Tax Calculations'),
    summaryTable
  );

  const doc = new Document({
    sections: [
      {
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeSlug = payload.periodLabel
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  const fileName = `ledgersnap-${payload.periodType}-report-${safeSlug || 'period'}.docx`;

  await saveFile(fileName, blob);

  return {
    id: crypto.randomUUID(),
    fileName,
    title: payload.title,
    periodType: payload.periodType,
    periodLabel: payload.periodLabel,
    createdAt: generatedAt,
    grossIncome,
    totalDeductions,
    netProfitLoss,
    estimatedTaxDue: netTaxDue,
    currency,
  };
}
