import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  SUPPORTED_CURRENCIES,
  type DailyIncomeEntry,
  type ExtractedInvoice,
  type FinancialReportPayload,
  type GeneratedReportRecord,
  type QuarterOption,
  type ReportDeductionEntry,
  type ReportEntityInfo,
  type ReportIncomeEntry,
  type ReportPeriodType,
  type ReportTaxSettings,
} from '../types/invoice';

interface DocsReportsViewProps {
  invoices: ExtractedInvoice[];
  dailyIncomes: DailyIncomeEntry[];
  createdReports: GeneratedReportRecord[];
  isGeneratingDoc: boolean;
  onGenerateReportDoc: (payload: FinancialReportPayload) => Promise<void>;
}

const ENTITY_TYPES = [
  'LLC',
  'S-Corporation',
  'C-Corporation',
  'Sole Proprietorship',
  'Partnership',
  'Nonprofit',
];

const DEDUCTION_CATEGORIES = [
  'Software & SaaS',
  'Utilities',
  'Logistics',
  'Office Supplies',
  'Professional Services',
  'Hardware',
  'Travel & Meals',
  'Rent & Facilities',
  'Marketing & Advertising',
  'Other',
];

const QUARTER_RANGES: Record<
  QuarterOption,
  { label: string; startMonth: number; endMonth: number; rangeText: string }
> = {
  Q1: { label: 'Q1 (Jan – Mar)', startMonth: 1, endMonth: 3, rangeText: 'Jan 1 – Mar 31' },
  Q2: { label: 'Q2 (Apr – Jun)', startMonth: 4, endMonth: 6, rangeText: 'Apr 1 – Jun 30' },
  Q3: { label: 'Q3 (Jul – Sep)', startMonth: 7, endMonth: 9, rangeText: 'Jul 1 – Sep 30' },
  Q4: { label: 'Q4 (Oct – Dec)', startMonth: 10, endMonth: 12, rangeText: 'Oct 1 – Dec 31' },
};

export function dateMatchesPeriod(
  dateStr: string,
  periodType: ReportPeriodType,
  year: number,
  quarter: QuarterOption
): boolean {
  const clean = (dateStr || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return false;
  const invYear = Number(match[1]);
  const invMonth = Number(match[2]);
  if (invYear !== year) return false;
  if (periodType === 'annual') return true;
  const q = QUARTER_RANGES[quarter];
  return invMonth >= q.startMonth && invMonth <= q.endMonth;
}

export const DocsReportsView: React.FC<DocsReportsViewProps> = ({
  invoices,
  dailyIncomes,
  createdReports,
  isGeneratingDoc,
  onGenerateReportDoc,
}) => {
  const currentYear = new Date().getFullYear();
  const currentQuarter = (
    `Q${Math.floor(new Date().getMonth() / 3) + 1}` as QuarterOption
  );

  const [periodType, setPeriodType] = useState<ReportPeriodType>('quarterly');
  const [fiscalYear, setFiscalYear] = useState<number>(currentYear);
  const [quarter, setQuarter] = useState<QuarterOption>(currentQuarter);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [importNote, setImportNote] = useState<string | null>(null);

  const [entity, setEntity] = useState<ReportEntityInfo>({
    entityName: '',
    entityType: 'LLC',
    taxId: '',
    preparedBy: '',
    accountingBasis: 'Accrual',
    currency: invoices[0]?.currency || dailyIncomes[0]?.currency || 'USD',
  });

  const [incomeItems, setIncomeItems] = useState<ReportIncomeEntry[]>([
    {
      id: crypto.randomUUID(),
      source: 'Gross Operating Revenue',
      notes: 'Primary sales & services',
      amount: 0,
    },
  ]);

  const [deductionItems, setDeductionItems] = useState<ReportDeductionEntry[]>(() =>
    invoices.map((inv) => ({
      id: `inv-${inv.id}`,
      category: inv.category || 'Other',
      description: inv.vendorName || inv.fileName,
      invoiceNumber: inv.invoiceNumber || '',
      date: inv.invoiceDate || '',
      amount: inv.totalAmount || 0,
      deductiblePct: 100,
    }))
  );

  const [taxSettings, setTaxSettings] = useState<ReportTaxSettings>({
    incomeTaxRatePct: 21,
    selfEmploymentTaxRatePct: 0,
    taxCredits: 0,
    estimatedPaymentsPaid: 0,
  });

  const periodLabel =
    periodType === 'annual' ? `FY ${fiscalYear}` : `${quarter} ${fiscalYear}`;
  const periodDateRange =
    periodType === 'annual'
      ? `Jan 1, ${fiscalYear} – Dec 31, ${fiscalYear}`
      : `${QUARTER_RANGES[quarter].rangeText}, ${fiscalYear}`;

  const defaultDocTitle = `${entity.entityName ? `${entity.entityName} — ` : ''}${periodLabel} ${
    periodType === 'annual' ? 'Annual' : 'Quarterly'
  } Financial & Tax Report`;

  const resolvedTitle = customTitle.trim() || defaultDocTitle;

  const handleLoadSessionInvoices = (includeUndated: boolean) => {
    const matched = invoices.filter((inv) => {
      if (!inv.invoiceDate && includeUndated) return true;
      return dateMatchesPeriod(inv.invoiceDate, periodType, fiscalYear, quarter);
    });

    const sourceList = matched.length > 0 ? matched : includeUndated ? invoices : [];
    const mapped: ReportDeductionEntry[] = sourceList.map((inv) => ({
      id: `inv-${inv.id}-${crypto.randomUUID().slice(0, 4)}`,
      category: inv.category || 'Other',
      description: inv.vendorName || inv.fileName,
      invoiceNumber: inv.invoiceNumber || '',
      date: inv.invoiceDate || '',
      amount: inv.totalAmount || 0,
      deductiblePct: 100,
    }));

    setDeductionItems(mapped);
    setImportNote(
      mapped.length > 0
        ? `Loaded ${mapped.length} invoice${mapped.length === 1 ? '' : 's'} for ${periodLabel}.`
        : `No invoices matched ${periodLabel}.`
    );
  };

  const matchingDailyIncomes = useMemo(
    () =>
      dailyIncomes.filter((entry) =>
        dateMatchesPeriod(entry.date, periodType, fiscalYear, quarter)
      ),
    [dailyIncomes, periodType, fiscalYear, quarter]
  );

  const handleLoadDailyIncomes = () => {
    if (matchingDailyIncomes.length === 0) {
      setImportNote(`No logged daily incomes matched ${periodLabel}.`);
      return;
    }

    const grouped = new Map<
      string,
      {
        source: string;
        category: string;
        total: number;
        count: number;
        minDate: string;
        maxDate: string;
      }
    >();

    for (const entry of matchingDailyIncomes) {
      const key = `${entry.source}||${entry.category}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.total += entry.amount;
        existing.count += 1;
        if (entry.date < existing.minDate) existing.minDate = entry.date;
        if (entry.date > existing.maxDate) existing.maxDate = entry.date;
      } else {
        grouped.set(key, {
          source: entry.source,
          category: entry.category,
          total: entry.amount,
          count: 1,
          minDate: entry.date,
          maxDate: entry.date,
        });
      }
    }

    const importedRows: ReportIncomeEntry[] = Array.from(grouped.values()).map((g) => ({
      id: crypto.randomUUID(),
      source: g.source,
      notes:
        g.count === 1
          ? `${g.category} · ${g.minDate}`
          : `${g.category} · ${g.count} daily entries (${g.minDate} to ${g.maxDate})`,
      amount: Number(g.total.toFixed(2)),
    }));

    setIncomeItems(importedRows);
    setImportNote(
      `Imported ${matchingDailyIncomes.length} daily income ${
        matchingDailyIncomes.length === 1 ? 'entry' : 'entries'
      } into Gross Income for ${periodLabel}.`
    );
  };

  const calculations = useMemo(() => {
    const grossIncome = incomeItems.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0
    );

    const categoryTotals = new Map<string, number>();
    let totalDeductions = 0;

    for (const d of deductionItems) {
      const pct = Math.min(100, Math.max(0, Number(d.deductiblePct) || 0));
      const deductible = Number((((Number(d.amount) || 0) * pct) / 100).toFixed(2));
      totalDeductions += deductible;
      const cat = d.category || 'Other';
      categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + deductible);
    }

    const netProfitLoss = grossIncome - totalDeductions;
    const taxableIncome = Math.max(0, netProfitLoss);
    const incomeTaxAmount = Number(
      ((taxableIncome * (Number(taxSettings.incomeTaxRatePct) || 0)) / 100).toFixed(2)
    );
    const seTaxAmount = Number(
      (
        (taxableIncome * (Number(taxSettings.selfEmploymentTaxRatePct) || 0)) /
        100
      ).toFixed(2)
    );
    const grossEstimatedTax = incomeTaxAmount + seTaxAmount;
    const credits = Math.max(0, Number(taxSettings.taxCredits) || 0);
    const paid = Math.max(0, Number(taxSettings.estimatedPaymentsPaid) || 0);
    const netTaxDue = grossEstimatedTax - credits - paid;
    const effectiveRate =
      grossIncome > 0 ? (Math.max(0, grossEstimatedTax - credits) / grossIncome) * 100 : 0;

    return {
      grossIncome,
      totalDeductions,
      netProfitLoss,
      taxableIncome,
      incomeTaxAmount,
      seTaxAmount,
      grossEstimatedTax,
      netTaxDue,
      effectiveRate,
      categorySummary: Array.from(categoryTotals.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [incomeItems, deductionItems, taxSettings]);

  const formatMoney = (val: number) => {
    const code = (entity.currency || 'USD').toUpperCase();
    const abs = Math.abs(val).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return val < 0 ? `-${code} ${abs}` : `${code} ${abs}`;
  };

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    void onGenerateReportDoc({
      title: resolvedTitle,
      periodType,
      periodLabel,
      periodDateRange,
      entity,
      incomeItems,
      deductionItems,
      taxSettings,
    });
  };

  return (
    <form onSubmit={handleSubmitCreate} className="space-y-6">
      {/* Period & Data Source Header Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Quarterly &amp; Annual Report Document
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Generate and download a formatted Quarterly or Annual Word (.docx) report with Entity Details, Gross Income, Itemized Deductions, Net Profit/Loss, and Tax Calculations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 no-print">
            {/* Report Cadence Toggle */}
            <div
              role="group"
              aria-label="Report period type"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => setPeriodType('quarterly')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodType === 'quarterly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Quarterly Report
              </button>
              <button
                type="button"
                onClick={() => setPeriodType('annual')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodType === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annual Report
              </button>
            </div>

            <select
              aria-label="Fiscal Year"
              value={fiscalYear}
              onChange={(e) => setFiscalYear(Number(e.target.value))}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
            >
              {[currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map(
                (yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                )
              )}
            </select>

            {periodType === 'quarterly' && (
              <select
                aria-label="Quarter"
                value={quarter}
                onChange={(e) => setQuarter(e.target.value as QuarterOption)}
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              >
                {(Object.keys(QUARTER_RANGES) as QuarterOption[]).map((q) => (
                  <option key={q} value={q}>
                    {QUARTER_RANGES[q].label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Invoice & Income Import Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div className="text-xs text-slate-600">
            Selected Window:{' '}
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {periodLabel} ({periodDateRange})
            </span>
            {importNote && (
              <span className="ml-3 text-teal-700 font-medium">{importNote}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleLoadDailyIncomes}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-teal-700" />
              Import {periodLabel} Daily Income ({matchingDailyIncomes.length})
            </button>

            <button
              type="button"
              onClick={() => handleLoadSessionInvoices(false)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-slate-600" />
              Match {periodLabel} Invoices (
              {
                invoices.filter((i) =>
                  dateMatchesPeriod(i.invoiceDate, periodType, fiscalYear, quarter)
                ).length
              }
              )
            </button>

            <button
              type="button"
              onClick={() => handleLoadSessionInvoices(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Load All Invoices ({invoices.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Builder + Live Ledger Preview */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          {/* 1. Header & Entity */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                1. Header &amp; Entity
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Report Document Title
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={defaultDocTitle}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Entity / Business Name
                </label>
                <input
                  type="text"
                  value={entity.entityName}
                  onChange={(e) =>
                    setEntity((prev) => ({ ...prev, entityName: e.target.value }))
                  }
                  placeholder="Acme Holdings LLC"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Entity Structure
                </label>
                <select
                  value={entity.entityType}
                  onChange={(e) =>
                    setEntity((prev) => ({ ...prev, entityType: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  {ENTITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tax ID / EIN (Optional)
                </label>
                <input
                  type="text"
                  value={entity.taxId}
                  onChange={(e) =>
                    setEntity((prev) => ({ ...prev, taxId: e.target.value }))
                  }
                  placeholder="XX-XXXXXXX"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Prepared By
                </label>
                <input
                  type="text"
                  value={entity.preparedBy}
                  onChange={(e) =>
                    setEntity((prev) => ({ ...prev, preparedBy: e.target.value }))
                  }
                  placeholder="Finance Team"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Accounting Basis
                </label>
                <select
                  value={entity.accountingBasis}
                  onChange={(e) =>
                    setEntity((prev) => ({
                      ...prev,
                      accountingBasis: e.target.value as 'Accrual' | 'Cash',
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  <option value="Accrual">Accrual</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Reporting Currency
                </label>
                <select
                  aria-label="Reporting Currency"
                  value={entity.currency || 'USD'}
                  onChange={(e) =>
                    setEntity((prev) => ({
                      ...prev,
                      currency: e.target.value,
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  {!SUPPORTED_CURRENCIES.some((c) => c.code === entity.currency) &&
                    entity.currency && (
                      <option value={entity.currency}>{entity.currency}</option>
                    )}
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* 2. Gross Income */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  2. Gross Income
                </h2>
                <p className="text-xs text-slate-500">
                  Revenue streams earned during {periodLabel}.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 no-print">
                {matchingDailyIncomes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleLoadDailyIncomes}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-teal-700 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Load Daily Income ({matchingDailyIncomes.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setIncomeItems((prev) => [
                      ...prev,
                      {
                        id: crypto.randomUUID(),
                        source: 'Additional Revenue',
                        notes: '',
                        amount: 0,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Income Row
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Revenue Source</th>
                      <th className="px-3 py-2.5 font-medium">Notes</th>
                      <th className="w-36 px-3 py-2.5 text-right font-medium">
                        Amount ({entity.currency})
                      </th>
                      <th className="w-10 px-2 py-2.5 no-print" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {incomeItems.map((item) => (
                      <tr key={item.id}>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={item.source}
                            onChange={(e) =>
                              setIncomeItems((prev) =>
                                prev.map((row) =>
                                  row.id === item.id
                                    ? { ...row, source: e.target.value }
                                    : row
                                )
                              )
                            }
                            className="h-8 w-full rounded border border-transparent px-2 text-slate-900 hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={item.notes}
                            onChange={(e) =>
                              setIncomeItems((prev) =>
                                prev.map((row) =>
                                  row.id === item.id
                                    ? { ...row, notes: e.target.value }
                                    : row
                                )
                              )
                            }
                            placeholder="Optional description"
                            className="h-8 w-full rounded border border-transparent px-2 text-slate-700 hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={item.amount}
                            onChange={(e) =>
                              setIncomeItems((prev) =>
                                prev.map((row) =>
                                  row.id === item.id
                                    ? { ...row, amount: Number(e.target.value) || 0 }
                                    : row
                                )
                              )
                            }
                            className="h-8 w-full rounded border border-transparent px-2 text-right font-mono font-medium text-slate-900 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-center no-print">
                          <button
                            type="button"
                            onClick={() =>
                              setIncomeItems((prev) =>
                                prev.filter((row) => row.id !== item.id)
                              )
                            }
                            aria-label="Remove income row"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 flex items-center justify-end gap-4 text-xs">
                <span className="text-slate-600">Total Gross Income</span>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatMoney(calculations.grossIncome)}
                </span>
              </div>
            </div>
          </section>

          {/* 3. Itemized Deductions */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  3. Itemized Deductions ({deductionItems.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Expenses and deductible operating costs for {periodLabel}.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDeductionItems((prev) => [
                    ...prev,
                    {
                      id: crypto.randomUUID(),
                      category: 'Professional Services',
                      description: 'New expense deduction',
                      invoiceNumber: '',
                      date: '',
                      amount: 0,
                      deductiblePct: 100,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 no-print"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Deduction
              </button>
            </div>

            <div className="p-6 space-y-4">
              {deductionItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 px-6 py-8 text-center text-xs text-slate-500">
                  No itemized deductions added yet. Add invoices, load matching invoices, or click Add Deduction.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-medium">Category</th>
                        <th className="px-3 py-2.5 font-medium">Vendor / Description</th>
                        <th className="w-28 px-3 py-2.5 font-medium">Invoice #</th>
                        <th className="w-32 px-3 py-2.5 font-medium">Date</th>
                        <th className="w-28 px-3 py-2.5 text-right font-medium">
                          Amount
                        </th>
                        <th className="w-20 px-3 py-2.5 text-right font-medium">
                          Deduct %
                        </th>
                        <th className="w-10 px-2 py-2.5 no-print" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {deductionItems.map((item) => (
                        <tr key={item.id}>
                          <td className="px-2 py-1.5">
                            <select
                              value={item.category}
                              onChange={(e) =>
                                setDeductionItems((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? { ...row, category: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="h-8 w-full rounded border border-transparent bg-white px-1.5 text-slate-900 hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                            >
                              {DEDUCTION_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                              {!DEDUCTION_CATEGORIES.includes(item.category) && (
                                <option value={item.category}>{item.category}</option>
                              )}
                            </select>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) =>
                                setDeductionItems((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? { ...row, description: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="h-8 w-full rounded border border-transparent px-1.5 text-slate-900 hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={item.invoiceNumber}
                              onChange={(e) =>
                                setDeductionItems((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? { ...row, invoiceNumber: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="h-8 w-full rounded border border-transparent px-1.5 font-mono text-slate-700 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="date"
                              value={item.date}
                              onChange={(e) =>
                                setDeductionItems((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? { ...row, date: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="h-8 w-full rounded border border-transparent px-1.5 font-mono text-slate-700 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              step="0.01"
                              value={item.amount}
                              onChange={(e) =>
                                setDeductionItems((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? { ...row, amount: Number(e.target.value) || 0 }
                                      : row
                                  )
                                )
                              }
                              className="h-8 w-full rounded border border-transparent px-1.5 text-right font-mono text-slate-900 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="1"
                              value={item.deductiblePct}
                              onChange={(e) =>
                                setDeductionItems((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? {
                                          ...row,
                                          deductiblePct: Math.min(
                                            100,
                                            Math.max(0, Number(e.target.value) || 0)
                                          ),
                                        }
                                      : row
                                  )
                                )
                              }
                              className="h-8 w-full rounded border border-transparent px-1.5 text-right font-mono text-slate-700 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-center no-print">
                            <button
                              type="button"
                              onClick={() =>
                                setDeductionItems((prev) =>
                                  prev.filter((row) => row.id !== item.id)
                                )
                              }
                              aria-label="Remove deduction row"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex items-center justify-end gap-4 text-xs">
                <span className="text-slate-600">Total Deductible Expenses</span>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatMoney(calculations.totalDeductions)}
                </span>
              </div>
            </div>
          </section>

          {/* 4. Tax Parameters */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                4. Net Profit / Loss &amp; Tax Calculation Inputs
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Income Tax Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={taxSettings.incomeTaxRatePct}
                  onChange={(e) =>
                    setTaxSettings((prev) => ({
                      ...prev,
                      incomeTaxRatePct: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Self-Employment / Other Tax (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={taxSettings.selfEmploymentTaxRatePct}
                  onChange={(e) =>
                    setTaxSettings((prev) => ({
                      ...prev,
                      selfEmploymentTaxRatePct: Math.max(
                        0,
                        Number(e.target.value) || 0
                      ),
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tax Credits ({entity.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={taxSettings.taxCredits}
                  onChange={(e) =>
                    setTaxSettings((prev) => ({
                      ...prev,
                      taxCredits: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Estimated Taxes Paid ({entity.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={taxSettings.estimatedPaymentsPaid}
                  onChange={(e) =>
                    setTaxSettings((prev) => ({
                      ...prev,
                      estimatedPaymentsPaid: Math.max(
                        0,
                        Number(e.target.value) || 0
                      ),
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Live Financial Statement Preview + Download Word Document CTA */}
        <aside className="space-y-6 xl:col-span-4 xl:sticky xl:top-20">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Statement Preview
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {periodType === 'annual' ? 'Annual' : 'Quarterly'} · {periodLabel}
              </p>
            </div>

            <div className="space-y-4 px-6 py-5 text-xs">
              <div className="space-y-1 border-b border-slate-100 pb-3">
                <div className="font-semibold text-slate-900">
                  {entity.entityName || 'Unspecified Entity'} ({entity.entityType})
                </div>
                <div className="text-slate-500">
                  {periodDateRange} · {entity.accountingBasis} Basis
                </div>
              </div>

              <dl className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Gross Income</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatMoney(calculations.grossIncome)}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Total Itemized Deductions</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    -{formatMoney(calculations.totalDeductions)}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
                  <dt className="font-semibold text-slate-900">
                    {calculations.netProfitLoss >= 0 ? 'Net Profit' : 'Net Loss'}
                  </dt>
                  <dd
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      calculations.netProfitLoss >= 0
                        ? 'text-green-700'
                        : 'text-red-700'
                    }`}
                  >
                    {formatMoney(calculations.netProfitLoss)}
                  </dd>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <dt className="text-slate-600">
                    Income Tax ({taxSettings.incomeTaxRatePct}%)
                  </dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {formatMoney(calculations.incomeTaxAmount)}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">
                    Self-Employment / Other ({taxSettings.selfEmploymentTaxRatePct}%)
                  </dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    {formatMoney(calculations.seTaxAmount)}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Credits &amp; Payments Applied</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    -
                    {formatMoney(
                      (Number(taxSettings.taxCredits) || 0) +
                        (Number(taxSettings.estimatedPaymentsPaid) || 0)
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
                  <dt className="font-semibold text-slate-900">
                    {calculations.netTaxDue >= 0
                      ? 'Estimated Tax Payable'
                      : 'Estimated Tax Refund'}
                  </dt>
                  <dd className="font-mono text-sm font-bold text-teal-700 tabular-nums">
                    {formatMoney(calculations.netTaxDue)}
                  </dd>
                </div>

                <div className="flex items-center justify-between text-slate-500">
                  <dt>Effective Tax Rate</dt>
                  <dd className="font-mono tabular-nums">
                    {calculations.effectiveRate.toFixed(2)}%
                  </dd>
                </div>
              </dl>

              {calculations.categorySummary.length > 0 && (
                <div className="border-t border-slate-200 pt-3">
                  <div className="mb-2 font-semibold text-slate-800">
                    Deductions by Category
                  </div>
                  <dl className="space-y-1.5">
                    {calculations.categorySummary.map(([cat, amt]) => (
                      <div key={cat} className="flex items-center justify-between">
                        <dt className="truncate pr-2 text-slate-600">{cat}</dt>
                        <dd className="font-mono text-slate-800 tabular-nums">
                          {formatMoney(amt)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>

            <div className="space-y-2.5 border-t border-slate-200 bg-slate-50/70 px-6 py-4 rounded-b-xl no-print">
              <button
                type="submit"
                disabled={isGeneratingDoc}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
              >
                <FileText className="h-4 w-4" />
                {isGeneratingDoc
                  ? 'Building Report Document...'
                  : `Download ${periodType === 'annual' ? 'Annual' : 'Quarterly'} Report (.docx)`}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save as PDF
              </button>
            </div>
          </div>

          {/* Downloaded Report History */}
          {createdReports.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white no-print">
              <div className="border-b border-slate-200 px-6 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Downloaded Reports ({createdReports.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200">
                {createdReports.map((doc) => (
                  <div key={doc.id} className="px-6 py-3.5 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 leading-snug">
                        {doc.title}
                      </span>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono tabular-nums">
                        Net: {doc.currency} {doc.netProfitLoss.toFixed(2)}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {doc.periodLabel}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </form>
  );
};
