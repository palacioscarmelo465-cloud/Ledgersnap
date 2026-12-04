import * as XLSX from 'xlsx';
import type { DailyIncomeEntry, ExtractedInvoice } from '../types/invoice';
import { saveFile } from './saveFile';

export interface WorkbookCurrencySummary {
  currency: string;
  invoiceCount: number;
  subtotal: number;
  tax: number;
  invoiceTotal: number;
  dailyIncomeCount: number;
  dailyIncomeTotal: number;
  netBalance: number;
}

export interface WorkbookCategorySummary {
  category: string;
  currency: string;
  invoiceCount: number;
  subtotal: number;
  tax: number;
  total: number;
}

export interface WorkbookCalculations {
  currencySummaries: WorkbookCurrencySummary[];
  categorySummaries: WorkbookCategorySummary[];
  totalLineItems: number;
  totalInvoices: number;
  totalDailyIncomeEntries: number;
}

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

export function computeWorkbookCalculations(
  invoices: ExtractedInvoice[],
  dailyIncomes: DailyIncomeEntry[]
): WorkbookCalculations {
  const byCurrency = new Map<string, WorkbookCurrencySummary>();
  const byCategory = new Map<string, WorkbookCategorySummary>();
  let totalLineItems = 0;

  const ensureCurrency = (codeRaw: string): WorkbookCurrencySummary => {
    const currency = (codeRaw || 'USD').trim().toUpperCase() || 'USD';
    let existing = byCurrency.get(currency);
    if (!existing) {
      existing = {
        currency,
        invoiceCount: 0,
        subtotal: 0,
        tax: 0,
        invoiceTotal: 0,
        dailyIncomeCount: 0,
        dailyIncomeTotal: 0,
        netBalance: 0,
      };
      byCurrency.set(currency, existing);
    }
    return existing;
  };

  for (const inv of invoices) {
    totalLineItems += inv.lineItems.length;
    const curr = ensureCurrency(inv.currency);
    const sub = Number(inv.subtotal) || 0;
    const tax = Number(inv.taxAmount) || 0;
    const tot = Number(inv.totalAmount) || 0;

    curr.invoiceCount += 1;
    curr.subtotal = round2(curr.subtotal + sub);
    curr.tax = round2(curr.tax + tax);
    curr.invoiceTotal = round2(curr.invoiceTotal + tot);

    const catName = (inv.category || 'Other').trim() || 'Other';
    const catKey = `${curr.currency}::${catName}`;
    const existingCat = byCategory.get(catKey);
    if (existingCat) {
      existingCat.invoiceCount += 1;
      existingCat.subtotal = round2(existingCat.subtotal + sub);
      existingCat.tax = round2(existingCat.tax + tax);
      existingCat.total = round2(existingCat.total + tot);
    } else {
      byCategory.set(catKey, {
        category: catName,
        currency: curr.currency,
        invoiceCount: 1,
        subtotal: round2(sub),
        tax: round2(tax),
        total: round2(tot),
      });
    }
  }

  for (const entry of dailyIncomes) {
    const curr = ensureCurrency(entry.currency);
    const amt = Number(entry.amount) || 0;
    curr.dailyIncomeCount += 1;
    curr.dailyIncomeTotal = round2(curr.dailyIncomeTotal + amt);
  }

  for (const summary of byCurrency.values()) {
    summary.netBalance = round2(summary.dailyIncomeTotal - summary.invoiceTotal);
  }

  return {
    currencySummaries: Array.from(byCurrency.values()).sort((a, b) =>
      a.currency.localeCompare(b.currency)
    ),
    categorySummaries: Array.from(byCategory.values()).sort(
      (a, b) => b.total - a.total
    ),
    totalLineItems,
    totalInvoices: invoices.length,
    totalDailyIncomeEntries: dailyIncomes.length,
  };
}

export interface ExcelExportOptions {
  fileName?: string;
  includeLineItems?: boolean;
  includeDailyIncome?: boolean;
}

export function downloadExcelWorkbook(
  invoices: ExtractedInvoice[],
  dailyIncomes: DailyIncomeEntry[],
  options: ExcelExportOptions = {}
): string {
  const {
    fileName = `LedgerSnap-Workbook-${new Date().toISOString().slice(0, 10)}.xlsx`,
    includeLineItems = true,
    includeDailyIncome = true,
  } = options;

  const cleanFileName = fileName.toLowerCase().endsWith('.xlsx')
    ? fileName
    : `${fileName}.xlsx`;

  const wb = XLSX.utils.book_new();
  const calcs = computeWorkbookCalculations(invoices, dailyIncomes);

  // Sheet 1: Summary & Calculations
  const summaryRows: Array<Array<string | number>> = [
    ['LedgerSnap Financial Calculations & Workbook Summary'],
    ['Generated At', new Date().toLocaleString('en-US')],
    ['Total Invoices', calcs.totalInvoices],
    ['Total Line Items', calcs.totalLineItems],
    ['Total Daily Income Entries', calcs.totalDailyIncomeEntries],
    [],
    [
      'Currency',
      'Invoices (#)',
      'Invoices Subtotal',
      'Invoices Tax',
      'Invoices Grand Total',
      'Daily Income (#)',
      'Daily Income Total',
      'Net Balance (Income - Invoices)',
    ],
  ];

  if (calcs.currencySummaries.length === 0) {
    summaryRows.push(['USD', 0, 0, 0, 0, 0, 0, 0]);
  } else {
    for (const row of calcs.currencySummaries) {
      summaryRows.push([
        row.currency,
        row.invoiceCount,
        row.subtotal,
        row.tax,
        row.invoiceTotal,
        row.dailyIncomeCount,
        row.dailyIncomeTotal,
        row.netBalance,
      ]);
    }
  }

  summaryRows.push([]);
  summaryRows.push(['Expense Breakdown by Category']);
  summaryRows.push([
    'Category',
    'Currency',
    'Invoice Count',
    'Subtotal',
    'Tax',
    'Total Amount',
  ]);
  for (const cat of calcs.categorySummaries) {
    summaryRows.push([
      cat.category,
      cat.currency,
      cat.invoiceCount,
      cat.subtotal,
      cat.tax,
      cat.total,
    ]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 28 },
    { wch: 14 },
    { wch: 18 },
    { wch: 16 },
    { wch: 20 },
    { wch: 16 },
    { wch: 20 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary & Calculations');

  // Sheet 2: Invoices
  const invoiceHeaders = [
    'Invoice #',
    'Vendor',
    'Vendor Email',
    'Invoice Date',
    'Due Date',
    'Category',
    'Currency',
    'Subtotal',
    'Tax',
    'Total Amount',
    'Payment Terms',
    'Line Items Count',
    'Source File',
    'Notes',
  ];
  const invoiceRows: Array<Array<string | number | { f: string }>> = [
    invoiceHeaders,
    ...invoices.map((inv) => [
      inv.invoiceNumber || '',
      inv.vendorName || '',
      inv.vendorEmail || '',
      inv.invoiceDate || '',
      inv.dueDate || '',
      inv.category || 'Other',
      inv.currency || 'USD',
      round2(inv.subtotal),
      round2(inv.taxAmount),
      round2(inv.totalAmount),
      inv.paymentTerms || '',
      inv.lineItems.length,
      inv.fileName || '',
      inv.notes || '',
    ]),
  ];

  if (invoices.length > 0) {
    const lastRow = invoices.length + 1;
    invoiceRows.push([
      'TOTAL',
      `${invoices.length} invoices`,
      '',
      '',
      '',
      '',
      '',
      { f: `SUM(H2:H${lastRow})` },
      { f: `SUM(I2:I${lastRow})` },
      { f: `SUM(J2:J${lastRow})` },
      '',
      { f: `SUM(L2:L${lastRow})` },
      '',
      '',
    ]);
  }

  const wsInvoices = XLSX.utils.aoa_to_sheet(invoiceRows);
  wsInvoices['!cols'] = [
    { wch: 16 },
    { wch: 26 },
    { wch: 24 },
    { wch: 13 },
    { wch: 13 },
    { wch: 22 },
    { wch: 10 },
    { wch: 14 },
    { wch: 12 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(wb, wsInvoices, 'Invoices');

  // Sheet 3: Line Items
  if (includeLineItems) {
    const lineItemHeaders = [
      'Invoice #',
      'Vendor',
      'Invoice Date',
      'Category',
      'Currency',
      'Item Description',
      'Quantity',
      'Unit Price',
      'Line Total',
    ];
    const flatItems: Array<Array<string | number | { f: string }>> = [lineItemHeaders];
    let rowIdx = 2;
    for (const inv of invoices) {
      for (const item of inv.lineItems) {
        flatItems.push([
          inv.invoiceNumber || '',
          inv.vendorName || '',
          inv.invoiceDate || '',
          inv.category || 'Other',
          inv.currency || 'USD',
          item.description || '',
          Number(item.quantity) || 0,
          round2(item.unitPrice),
          { f: `G${rowIdx}*H${rowIdx}` },
        ]);
        rowIdx += 1;
      }
    }

    if (flatItems.length > 1) {
      const lastItemRow = flatItems.length;
      flatItems.push([
        'TOTAL',
        '',
        '',
        '',
        '',
        `${flatItems.length - 1} line items`,
        { f: `SUM(G2:G${lastItemRow})` },
        '',
        { f: `SUM(I2:I${lastItemRow})` },
      ]);
    }

    const wsItems = XLSX.utils.aoa_to_sheet(flatItems);
    wsItems['!cols'] = [
      { wch: 16 },
      { wch: 24 },
      { wch: 13 },
      { wch: 20 },
      { wch: 10 },
      { wch: 34 },
      { wch: 12 },
      { wch: 14 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, wsItems, 'Line Items');
  }

  // Sheet 4: Daily Income
  if (includeDailyIncome) {
    const incomeHeaders = [
      'Date',
      'Source',
      'Category',
      'Payment Method',
      'Currency',
      'Amount',
      'Notes',
    ];
    const incomeRows: Array<Array<string | number | { f: string }>> = [
      incomeHeaders,
      ...dailyIncomes.map((entry) => [
        entry.date,
        entry.source,
        entry.category,
        entry.paymentMethod,
        entry.currency,
        round2(entry.amount),
        entry.notes || '',
      ]),
    ];

    if (dailyIncomes.length > 0) {
      const lastIncomeRow = dailyIncomes.length + 1;
      incomeRows.push([
        'TOTAL',
        `${dailyIncomes.length} entries`,
        '',
        '',
        '',
        { f: `SUM(F2:F${lastIncomeRow})` },
        '',
      ]);
    }

    const wsIncome = XLSX.utils.aoa_to_sheet(incomeRows);
    wsIncome['!cols'] = [
      { wch: 13 },
      { wch: 28 },
      { wch: 20 },
      { wch: 16 },
      { wch: 10 },
      { wch: 15 },
      { wch: 34 },
    ];
    XLSX.utils.book_append_sheet(wb, wsIncome, 'Daily Income');
  }

  const b64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) as string;
  void saveFile(cleanFileName, b64, true).catch((e) => console.error('Save failed:', e));
  return cleanFileName;
}
