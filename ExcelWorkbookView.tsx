import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Download,
  FileSpreadsheet,
  Table2,
} from 'lucide-react';
import { computeWorkbookCalculations } from '../lib/excelExport';
import type { DailyIncomeEntry, ExtractedInvoice } from '../types/invoice';

interface ExcelWorkbookViewProps {
  invoices: ExtractedInvoice[];
  dailyIncomes: DailyIncomeEntry[];
  onDownloadWorkbook: (options: {
    fileName: string;
    includeLineItems: boolean;
    includeDailyIncome: boolean;
  }) => void;
  onGoToInvoices: () => void;
}

type PreviewSheetTab = 'summary' | 'invoices' | 'lineItems' | 'dailyIncome';

export const ExcelWorkbookView: React.FC<ExcelWorkbookViewProps> = ({
  invoices,
  dailyIncomes,
  onDownloadWorkbook,
  onGoToInvoices,
}) => {
  const defaultFileName = `LedgerSnap-Workbook-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const [fileName, setFileName] = useState(defaultFileName);
  const [includeLineItems, setIncludeLineItems] = useState(true);
  const [includeDailyIncome, setIncludeDailyIncome] = useState(true);
  const [activePreviewSheet, setActivePreviewSheet] =
    useState<PreviewSheetTab>('summary');

  const calcs = useMemo(
    () => computeWorkbookCalculations(invoices, dailyIncomes),
    [invoices, dailyIncomes]
  );

  const flatLineItems = useMemo(() => {
    const rows: Array<{
      invoiceNumber: string;
      vendorName: string;
      invoiceDate: string;
      currency: string;
      description: string;
      quantity: number;
      unitPrice: number;
      lineTotal: number;
    }> = [];
    for (const inv of invoices) {
      for (const item of inv.lineItems) {
        rows.push({
          invoiceNumber: inv.invoiceNumber,
          vendorName: inv.vendorName,
          invoiceDate: inv.invoiceDate,
          currency: inv.currency,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
        });
      }
    }
    return rows;
  }, [invoices]);

  const handleDownload = (e: React.FormEvent) => {
    e.preventDefault();
    onDownloadWorkbook({
      fileName: fileName.trim() || defaultFileName,
      includeLineItems,
      includeDailyIncome,
    });
  };

  return (
    <div className="space-y-6">
      {/* Export Controls Card */}
      <form
        onSubmit={handleDownload}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-teal-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Downloadable Excel Workbook (.xlsx)
              </h1>
              <p className="mt-0.5 text-sm text-slate-600">
                Includes calculated totals, live Excel SUM formulas, itemized line items, and daily income across dedicated sheets.
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Download Excel (.xlsx)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Excel File Name
            </label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder={defaultFileName}
              className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeLineItems}
              onChange={(e) => setIncludeLineItems(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Include &ldquo;Line Items&rdquo; Sheet ({flatLineItems.length} rows)</span>
          </label>

          <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDailyIncome}
              onChange={(e) => setIncludeDailyIncome(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>
              Include &ldquo;Daily Income&rdquo; Sheet ({dailyIncomes.length} rows)
            </span>
          </label>
        </div>
      </form>

      {/* Empty prompt if no data at all */}
      {invoices.length === 0 && dailyIncomes.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <Calculator className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-sm font-semibold text-slate-900">
            Workbook is currently empty
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Add invoices or log daily income first to populate the calculated sheets, or download the empty template now.
          </p>
          <button
            type="button"
            onClick={onGoToInvoices}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Calculator className="h-3.5 w-3.5 text-teal-700" />
            Go to Invoices
          </button>
        </div>
      )}

      {/* Multi-Sheet Preview */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <Table2 className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-semibold text-slate-900">
              Workbook Sheet Preview
            </h2>
          </div>

          <div
            role="tablist"
            aria-label="Excel workbook sheets"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activePreviewSheet === 'summary'}
              onClick={() => setActivePreviewSheet('summary')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                activePreviewSheet === 'summary'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Summary & Calculations
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activePreviewSheet === 'invoices'}
              onClick={() => setActivePreviewSheet('invoices')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                activePreviewSheet === 'invoices'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Invoices ({invoices.length})
            </button>
            {includeLineItems && (
              <button
                type="button"
                role="tab"
                aria-selected={activePreviewSheet === 'lineItems'}
                onClick={() => setActivePreviewSheet('lineItems')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  activePreviewSheet === 'lineItems'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Line Items ({flatLineItems.length})
              </button>
            )}
            {includeDailyIncome && (
              <button
                type="button"
                role="tab"
                aria-selected={activePreviewSheet === 'dailyIncome'}
                onClick={() => setActivePreviewSheet('dailyIncome')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  activePreviewSheet === 'dailyIncome'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daily Income ({dailyIncomes.length})
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {activePreviewSheet === 'summary' && (
            <div className="divide-y divide-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Currency</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Invoices</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Subtotal</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tax</th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Invoices Total
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Daily Income
                    </th>
                    <th className="px-4 py-2.5 text-right font-semibold">
                      Net Balance
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {calcs.currencySummaries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No financial rows yet.
                      </td>
                    </tr>
                  ) : (
                    calcs.currencySummaries.map((row) => (
                      <tr key={row.currency} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          {row.currency}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {row.invoiceCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {row.subtotal.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                          {row.tax.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {row.invoiceTotal.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-green-700">
                          {row.dailyIncomeTotal.toFixed(2)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                            row.netBalance >= 0 ? 'text-teal-700' : 'text-red-700'
                          }`}
                        >
                          {row.netBalance.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {calcs.categorySummaries.length > 0 && (
                <div className="p-5">
                  <h3 className="mb-3 text-xs font-semibold text-slate-800">
                    Invoice Category Breakdown
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2 font-semibold">Category</th>
                          <th className="px-3.5 py-2 font-semibold">Currency</th>
                          <th className="px-3.5 py-2 text-right font-semibold">
                            Count
                          </th>
                          <th className="px-3.5 py-2 text-right font-semibold">
                            Subtotal
                          </th>
                          <th className="px-3.5 py-2 text-right font-semibold">
                            Tax
                          </th>
                          <th className="px-3.5 py-2 text-right font-semibold">
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {calcs.categorySummaries.map((cat) => (
                          <tr key={`${cat.currency}-${cat.category}`}>
                            <td className="px-3.5 py-2 font-medium text-slate-900">
                              {cat.category}
                            </td>
                            <td className="px-3.5 py-2 font-mono text-slate-600">
                              {cat.currency}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700">
                              {cat.invoiceCount}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700">
                              {cat.subtotal.toFixed(2)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700">
                              {cat.tax.toFixed(2)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {cat.total.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activePreviewSheet === 'invoices' && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Invoice #</th>
                  <th className="px-4 py-2.5 font-semibold">Vendor</th>
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Currency</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Subtotal</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Tax</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoices.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No invoices added yet.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                        {inv.invoiceNumber || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {inv.vendorName}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                        {inv.invoiceDate || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{inv.category}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">
                        {inv.currency}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {inv.subtotal.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {inv.taxAmount.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {inv.totalAmount.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreviewSheet === 'lineItems' && includeLineItems && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Invoice #</th>
                  <th className="px-4 py-2.5 font-semibold">Vendor</th>
                  <th className="px-4 py-2.5 font-semibold">Description</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Unit Price
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Line Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {flatLineItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No invoice line items added yet.
                    </td>
                  </tr>
                ) : (
                  flatLineItems.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                        {row.invoiceNumber || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {row.vendorName}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {row.description}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {row.quantity}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {row.currency} {row.unitPrice.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {row.currency} {row.lineTotal.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activePreviewSheet === 'dailyIncome' && includeDailyIncome && (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Source</th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Method</th>
                  <th className="px-4 py-2.5 font-semibold">Currency</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dailyIncomes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No daily income logged yet.
                    </td>
                  </tr>
                ) : (
                  dailyIncomes.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-700 tabular-nums">
                        {entry.date}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {entry.source}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {entry.category}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {entry.paymentMethod}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">
                        {entry.currency}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-green-700">
                        {entry.amount.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
