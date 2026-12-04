import React, { useMemo } from 'react';
import {
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { saveFile } from '../lib/saveFile';
import {
  SUPPORTED_CURRENCIES,
  type ExtractedInvoice,
  type InvoiceLineItem,
} from '../types/invoice';

interface UploadExtractViewProps {
  invoices: ExtractedInvoice[];
  selectedInvoiceId: string | null;
  onSelectInvoice: (id: string) => void;
  onAddManualInvoice: () => void;
  onUpdateInvoice: (id: string, patch: Partial<ExtractedInvoice>) => void;
  onRemoveInvoice: (id: string) => void;
  onDownloadExcel: () => void;
}

const CATEGORIES = [
  'Software & SaaS',
  'Utilities',
  'Logistics',
  'Office Supplies',
  'Professional Services',
  'Hardware',
  'Travel & Meals',
  'Other',
];

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(invoices: ExtractedInvoice[], fileName: string) {
  const headers = [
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
    'Reference',
    'Notes',
  ];
  const rows = invoices.map((inv) => [
    inv.invoiceNumber,
    inv.vendorName,
    inv.vendorEmail,
    inv.invoiceDate,
    inv.dueDate,
    inv.category,
    inv.currency,
    inv.subtotal,
    inv.taxAmount,
    inv.totalAmount,
    inv.paymentTerms,
    inv.fileName,
    inv.notes,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  void saveFile(fileName, blob).catch((e) => console.error('Save failed:', e));
}

export const UploadExtractView: React.FC<UploadExtractViewProps> = ({
  invoices,
  selectedInvoiceId,
  onSelectInvoice,
  onAddManualInvoice,
  onUpdateInvoice,
  onRemoveInvoice,
  onDownloadExcel,
}) => {
  const selectedInvoice =
    invoices.find((inv) => inv.id === selectedInvoiceId) ?? invoices[0] ?? null;

  const batchTotals = useMemo(() => {
    const byCurrency = new Map<
      string,
      { currency: string; count: number; subtotal: number; tax: number; total: number }
    >();
    for (const inv of invoices) {
      const code = (inv.currency || 'USD').toUpperCase();
      const existing = byCurrency.get(code) ?? {
        currency: code,
        count: 0,
        subtotal: 0,
        tax: 0,
        total: 0,
      };
      existing.count += 1;
      existing.subtotal = round2(existing.subtotal + (Number(inv.subtotal) || 0));
      existing.tax = round2(existing.tax + (Number(inv.taxAmount) || 0));
      existing.total = round2(existing.total + (Number(inv.totalAmount) || 0));
      byCurrency.set(code, existing);
    }
    return Array.from(byCurrency.values());
  }, [invoices]);

  const selectedLineItemsSum = useMemo(() => {
    if (!selectedInvoice) return 0;
    return round2(
      selectedInvoice.lineItems.reduce(
        (sum, item) => sum + (Number(item.lineTotal) || 0),
        0
      )
    );
  }, [selectedInvoice]);

  const selectedComputedTotal = useMemo(() => {
    if (!selectedInvoice) return 0;
    return round2(
      (Number(selectedInvoice.subtotal) || 0) +
        (Number(selectedInvoice.taxAmount) || 0)
    );
  }, [selectedInvoice]);

  const updateLineItem = (itemId: string, patch: Partial<InvoiceLineItem>) => {
    if (!selectedInvoice) return;
    const nextItems = selectedInvoice.lineItems.map((item) => {
      if (item.id !== itemId) return item;
      const updated = { ...item, ...patch };
      if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
        updated.lineTotal = round2(updated.quantity * updated.unitPrice);
      }
      return updated;
    });
    const nextSubtotal = round2(
      nextItems.reduce((sum, item) => sum + (Number(item.lineTotal) || 0), 0)
    );
    const nextTotal = round2(nextSubtotal + (Number(selectedInvoice.taxAmount) || 0));
    onUpdateInvoice(selectedInvoice.id, {
      lineItems: nextItems,
      subtotal: nextSubtotal,
      totalAmount: nextTotal,
    });
  };

  const addLineItem = () => {
    if (!selectedInvoice) return;
    const newItem: InvoiceLineItem = {
      id: crypto.randomUUID(),
      description: 'New line item',
      quantity: 1,
      unitPrice: 0,
      lineTotal: 0,
    };
    onUpdateInvoice(selectedInvoice.id, {
      lineItems: [...selectedInvoice.lineItems, newItem],
    });
  };

  const removeLineItem = (itemId: string) => {
    if (!selectedInvoice) return;
    const nextItems = selectedInvoice.lineItems.filter((item) => item.id !== itemId);
    const nextSubtotal = round2(
      nextItems.reduce((sum, item) => sum + (Number(item.lineTotal) || 0), 0)
    );
    const nextTotal = round2(nextSubtotal + (Number(selectedInvoice.taxAmount) || 0));
    onUpdateInvoice(selectedInvoice.id, {
      lineItems: nextItems,
      subtotal: nextItems.length > 0 ? nextSubtotal : selectedInvoice.subtotal,
      totalAmount: nextItems.length > 0 ? nextTotal : selectedInvoice.totalAmount,
    });
  };

  const handleRecalculateFromItems = () => {
    if (!selectedInvoice) return;
    const subtotal =
      selectedInvoice.lineItems.length > 0
        ? selectedLineItemsSum
        : round2(selectedInvoice.subtotal);
    const totalAmount = round2(subtotal + (Number(selectedInvoice.taxAmount) || 0));
    onUpdateInvoice(selectedInvoice.id, { subtotal, totalAmount });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white px-5 py-5 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-teal-700">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">
                Invoices & Calculations
              </h1>
              <p className="mt-0.5 text-sm text-slate-600">
                Add each invoice&apos;s details and line items. Subtotals, tax and totals are calculated automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onAddManualInvoice}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Invoice
          </button>
        </div>
      </div>

      {/* Empty State */}
      {invoices.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <Calculator className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">No invoices yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Add an invoice to run subtotal, tax and total calculations, then download an Excel workbook or a Quarterly/Annual report.
          </p>
          <button
            type="button"
            onClick={onAddManualInvoice}
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add First Invoice
          </button>
        </div>
      )}

      {/* Batch Calculation Totals Strip */}
      {invoices.length > 0 && (
        <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-5 py-4">
            <div className="text-xs font-medium text-slate-500">
              Invoices Gathered
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {invoices.length}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {invoices.reduce((sum, i) => sum + i.lineItems.length, 0)} total line items
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-medium text-slate-500">
              Combined Subtotal
            </div>
            <div className="mt-1.5 space-y-0.5">
              {batchTotals.map((row) => (
                <div
                  key={row.currency}
                  className="font-mono text-lg font-semibold text-slate-900 tabular-nums"
                >
                  {row.currency} {row.subtotal.toFixed(2)}
                </div>
              ))}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">Pre-tax invoice total</div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-medium text-slate-500">Combined Tax</div>
            <div className="mt-1.5 space-y-0.5">
              {batchTotals.map((row) => (
                <div
                  key={row.currency}
                  className="font-mono text-lg font-semibold text-slate-900 tabular-nums"
                >
                  {row.currency} {row.tax.toFixed(2)}
                </div>
              ))}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">VAT / GST / Sales tax</div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs font-medium text-slate-500">
              Invoices Grand Total
            </div>
            <div className="mt-1.5 space-y-0.5">
              {batchTotals.map((row) => (
                <div
                  key={row.currency}
                  className="font-mono text-lg font-semibold text-teal-700 tabular-nums"
                >
                  {row.currency} {row.total.toFixed(2)}
                </div>
              ))}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">Ready for Excel export</div>
          </div>
        </div>
      )}

      {/* Extracted Queue Strip */}
      {invoices.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
            <div className="flex items-center gap-3 text-sm">
              <span className="font-semibold text-slate-900">Invoice Ledger</span>
              <span className="text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {invoices.length} {invoices.length === 1 ? 'document' : 'documents'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    invoices,
                    `ledgersnap-invoices-${new Date().toISOString().slice(0, 10)}.csv`
                  )
                }
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={onDownloadExcel}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Download Excel (.xlsx)
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {invoices.map((inv) => {
              const isSelected = selectedInvoice?.id === inv.id;
              return (
                <div
                  key={inv.id}
                  className={`flex flex-wrap items-center justify-between gap-4 px-5 py-3 transition-colors ${
                    isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectInvoice(inv.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-sm font-medium text-slate-900">
                          {inv.vendorName}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-slate-600 tabular-nums">
                          {inv.invoiceNumber || 'No #'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {inv.invoiceDate || 'No date'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="truncate text-xs text-slate-500">
                          {inv.category || 'Other'}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-5 shrink-0">
                    <div className="text-right">
                      <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {inv.currency} {inv.totalAmount.toFixed(2)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                        Sub {inv.subtotal.toFixed(2)} + Tax {inv.taxAmount.toFixed(2)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveInvoice(inv.id)}
                      aria-label={`Remove ${inv.fileName}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Split Inspector */}
      {selectedInvoice && (
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Right: Structured Invoice Form + Calculations */}
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-12">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Invoice Info & Calculations
                </h2>
                <p className="text-xs text-slate-500">
                  Editing line items, subtotal, or tax updates your workbook and report totals automatically.
                </p>
              </div>

              <button
                type="button"
                onClick={handleRecalculateFromItems}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5 text-teal-700" />
                Recalculate Totals
              </button>
            </div>

            <div className="flex-1 space-y-5 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vendor Name
                  </label>
                  <input
                    type="text"
                    value={selectedInvoice.vendorName}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        vendorName: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={selectedInvoice.invoiceNumber}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        invoiceNumber: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Invoice Date
                  </label>
                  <input
                    type="date"
                    value={selectedInvoice.invoiceDate}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        invoiceDate: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={selectedInvoice.dueDate}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        dueDate: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Vendor Email
                  </label>
                  <input
                    type="email"
                    value={selectedInvoice.vendorEmail}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        vendorEmail: e.target.value,
                      })
                    }
                    placeholder="billing@vendor.com"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Category
                  </label>
                  <select
                    value={selectedInvoice.category}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        category: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Financial Totals Row */}
              <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Currency
                  </label>
                  <select
                    aria-label="Invoice Currency"
                    value={selectedInvoice.currency || 'USD'}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        currency: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  >
                    {!SUPPORTED_CURRENCIES.some(
                      (c) => c.code === selectedInvoice.currency
                    ) &&
                      selectedInvoice.currency && (
                        <option value={selectedInvoice.currency}>
                          {selectedInvoice.currency}
                        </option>
                      )}
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) — {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Subtotal
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={selectedInvoice.subtotal}
                    onChange={(e) => {
                      const nextSubtotal = Number(e.target.value) || 0;
                      onUpdateInvoice(selectedInvoice.id, {
                        subtotal: nextSubtotal,
                        totalAmount: round2(
                          nextSubtotal + (Number(selectedInvoice.taxAmount) || 0)
                        ),
                      });
                    }}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tax
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={selectedInvoice.taxAmount}
                    onChange={(e) => {
                      const nextTax = Number(e.target.value) || 0;
                      onUpdateInvoice(selectedInvoice.id, {
                        taxAmount: nextTax,
                        totalAmount: round2(
                          (Number(selectedInvoice.subtotal) || 0) + nextTax
                        ),
                      });
                    }}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-900">
                    Total Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={selectedInvoice.totalAmount}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        totalAmount: Number(e.target.value) || 0,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-400 bg-slate-50 px-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>
              </div>

              {/* Calculation Check Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <div className="text-slate-600">
                  Line Items Sum:{' '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {selectedInvoice.currency} {selectedLineItemsSum.toFixed(2)}
                  </span>
                  <span className="mx-2 text-slate-300">·</span>
                  Subtotal + Tax:{' '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {selectedInvoice.currency} {selectedComputedTotal.toFixed(2)}
                  </span>
                </div>
                {selectedInvoice.lineItems.length > 0 &&
                  Math.abs(selectedLineItemsSum - selectedInvoice.subtotal) > 0.01 && (
                    <button
                      type="button"
                      onClick={handleRecalculateFromItems}
                      className="font-medium text-teal-700 hover:text-teal-800"
                    >
                      Sync subtotal to line items
                    </button>
                  )}
              </div>

              {/* Line Items Table */}
              <div className="border-t border-slate-200 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-800">
                    Line Items ({selectedInvoice.lineItems.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Row
                  </button>
                </div>

                {selectedInvoice.lineItems.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Description</th>
                          <th className="w-20 px-3 py-2 text-right font-medium">
                            Qty
                          </th>
                          <th className="w-28 px-3 py-2 text-right font-medium">
                            Unit Price
                          </th>
                          <th className="w-28 px-3 py-2 text-right font-medium">
                            Total
                          </th>
                          <th className="w-10 px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedInvoice.lineItems.map((item) => (
                          <tr key={item.id}>
                            <td className="px-2 py-1.5">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) =>
                                  updateLineItem(item.id, {
                                    description: e.target.value,
                                  })
                                }
                                className="h-8 w-full rounded border border-transparent px-1.5 text-slate-900 hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step="any"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateLineItem(item.id, {
                                    quantity: Number(e.target.value) || 0,
                                  })
                                }
                                className="h-8 w-full rounded border border-transparent px-1.5 text-right font-mono text-slate-900 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step="0.01"
                                value={item.unitPrice}
                                onChange={(e) =>
                                  updateLineItem(item.id, {
                                    unitPrice: Number(e.target.value) || 0,
                                  })
                                }
                                className="h-8 w-full rounded border border-transparent px-1.5 text-right font-mono text-slate-900 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <input
                                type="number"
                                step="0.01"
                                value={item.lineTotal}
                                onChange={(e) =>
                                  updateLineItem(item.id, {
                                    lineTotal: Number(e.target.value) || 0,
                                  })
                                }
                                className="h-8 w-full rounded border border-transparent px-1.5 text-right font-mono font-medium text-slate-900 tabular-nums hover:border-slate-200 focus:border-teal-700 focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => removeLineItem(item.id)}
                                aria-label="Delete line item"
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
                ) : (
                  <p className="text-xs text-slate-500">
                    No itemized rows detected on this invoice. Click Add Row to enter items and auto-calculate subtotal.
                  </p>
                )}
              </div>

              {/* Payment Terms & Notes */}
              <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Payment Terms
                  </label>
                  <input
                    type="text"
                    value={selectedInvoice.paymentTerms}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        paymentTerms: e.target.value,
                      })
                    }
                    placeholder="e.g. Net 30"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={selectedInvoice.notes}
                    onChange={(e) =>
                      onUpdateInvoice(selectedInvoice.id, {
                        notes: e.target.value,
                      })
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>
              </div>
            </div>

            {/* Action Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4 rounded-b-xl">
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    [selectedInvoice],
                    `invoice-${selectedInvoice.invoiceNumber || selectedInvoice.id.slice(0, 6)}.csv`
                  )
                }
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4 text-slate-600" />
                Export This Invoice CSV
              </button>

              <button
                type="button"
                onClick={onDownloadExcel}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Download Full Excel (.xlsx)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
