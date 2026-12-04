import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Calculator,
  X,
} from 'lucide-react';
import {
  createDailyIncome,
  deleteDailyIncome,
  loadDailyIncomes,
  updateDailyIncome,
} from './lib/dailyIncomeStore';
import {
  computeWorkbookCalculations,
  downloadExcelWorkbook,
} from './lib/excelExport';
import { downloadReportWordDocument } from './lib/reportDocExport';
import type {
  ConfirmActionState,
  DailyIncomeEntry,
  DailyIncomeInput,
  ExtractedInvoice,
  FinancialReportPayload,
  GeneratedReportRecord,
} from './types/invoice';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { DailyIncomeView } from './components/DailyIncomeView';
import { DocsReportsView } from './components/DocsReportsView';
import { ExcelWorkbookView } from './components/ExcelWorkbookView';
import { UploadExtractView } from './components/UploadExtractView';

type NavTab = 'upload' | 'income' | 'excel' | 'reports';

interface BannerNotice {
  type: 'success' | 'error';
  message: string;
}

const INVOICES_STORAGE_KEY = 'ledgersnap_invoices_v1';

function loadStoredInvoices(): ExtractedInvoice[] {
  try {
    const raw = localStorage.getItem(INVOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((inv) => ({
      ...inv,
      previewUrl: undefined,
      lineItems: Array.isArray(inv.lineItems) ? inv.lineItems : [],
    }));
  } catch {
    return [];
  }
}

function saveStoredInvoices(invoices: ExtractedInvoice[]) {
  try {
    const serializable = invoices.map(({ previewUrl: _previewUrl, ...rest }) => ({
      ...rest,
      rawText: (rest.rawText || '').slice(0, 12000),
    }));
    localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(serializable));
  } catch (err) {
    console.error('Failed to save invoices to localStorage:', err);
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('upload');
  const [notice, setNotice] = useState<BannerNotice | null>(null);

  // Invoices state (stored locally in browser)
  const [invoices, setInvoices] = useState<ExtractedInvoice[]>(() =>
    loadStoredInvoices()
  );
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(
    () => loadStoredInvoices()[0]?.id ?? null
  );

  // Daily income state (stored locally in browser)
  const [dailyIncomes, setDailyIncomes] = useState<DailyIncomeEntry[]>(() =>
    loadDailyIncomes()
  );

  // Downloaded report documents history
  const [createdReports, setCreatedReports] = useState<GeneratedReportRecord[]>([]);
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false);

  // Confirmation modal
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);

  useEffect(() => {
    saveStoredInvoices(invoices);
  }, [invoices]);

  const showNotice = useCallback((type: 'success' | 'error', message: string) => {
    setNotice({ type, message });
  }, []);

  // ---------- Invoices ----------

  const handleAddManualInvoice = () => {
    const today = new Date().toISOString().slice(0, 10);
    const manual: ExtractedInvoice = {
      id: crypto.randomUUID(),
      fileName: 'Manual Invoice Entry',
      mimeType: '',
      ocrEngine: 'manual',
      extractedAt: new Date().toISOString(),
      vendorName: 'New Vendor',
      vendorEmail: '',
      invoiceNumber: `INV-${String(invoices.length + 1).padStart(3, '0')}`,
      invoiceDate: today,
      dueDate: '',
      currency: invoices[0]?.currency || dailyIncomes[0]?.currency || 'USD',
      subtotal: 0,
      taxAmount: 0,
      totalAmount: 0,
      paymentTerms: 'Net 30',
      category: 'Professional Services',
      notes: '',
      confidenceNote: '',
      rawText: '',
      lineItems: [
        {
          id: crypto.randomUUID(),
          description: 'Service or item',
          quantity: 1,
          unitPrice: 0,
          lineTotal: 0,
        },
      ],
    };
    setInvoices((prev) => [manual, ...prev]);
    setSelectedInvoiceId(manual.id);
    setActiveTab('upload');
  };

  const handleUpdateInvoice = (id: string, patch: Partial<ExtractedInvoice>) => {
    setInvoices((prev) =>
      prev.map((inv) => (inv.id === id ? { ...inv, ...patch } : inv))
    );
  };

  const handleRemoveInvoice = (id: string) => {
    setInvoices((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      const next = prev.filter((i) => i.id !== id);
      if (selectedInvoiceId === id) {
        setSelectedInvoiceId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  // ---------- Daily Income Actions ----------

  const handleAddDailyIncome = (input: DailyIncomeInput) => {
    const next = createDailyIncome(input);
    setDailyIncomes(next);
    showNotice(
      'success',
      `Saved ${input.currency} ${input.amount.toFixed(2)} (${input.source}) for ${input.date}.`
    );
  };

  const handleUpdateDailyIncome = (entryId: string, input: DailyIncomeInput) => {
    const next = updateDailyIncome(entryId, input);
    setDailyIncomes(next);
    showNotice(
      'success',
      `Updated daily income entry for ${input.date} (${input.currency} ${input.amount.toFixed(2)}).`
    );
  };

  const handleDeleteDailyIncomePrompt = (entry: DailyIncomeEntry) => {
    setConfirmAction({
      title: 'Delete Daily Income Entry?',
      description:
        'This will permanently remove this income record from your daily ledger.',
      details: [
        `Date: ${entry.date}`,
        `Source: ${entry.source}`,
        `Amount: ${entry.currency} ${entry.amount.toFixed(2)}`,
      ],
      confirmLabel: 'Delete Entry',
      variant: 'danger',
      onConfirm: () => {
        const next = deleteDailyIncome(entry.id);
        setDailyIncomes(next);
        showNotice('success', `Deleted income entry for ${entry.date}.`);
      },
    });
  };

  // ---------- Excel & Report Document Actions ----------

  const handleDownloadExcel = (
    options?: {
      fileName?: string;
      includeLineItems?: boolean;
      includeDailyIncome?: boolean;
    }
  ) => {
    try {
      const downloadedName = downloadExcelWorkbook(invoices, dailyIncomes, options);
      showNotice('success', `Downloaded Excel workbook "${downloadedName}".`);
    } catch (err: unknown) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to build Excel workbook.'
      );
    }
  };

  const handleGenerateReportDoc = async (payload: FinancialReportPayload) => {
    setIsGeneratingDoc(true);
    try {
      const record = await downloadReportWordDocument(payload);
      setCreatedReports((prev) => [record, ...prev]);
      showNotice(
        'success',
        `Downloaded ${
          payload.periodType === 'annual' ? 'Annual' : 'Quarterly'
        } report document "${record.fileName}".`
      );
    } catch (err: unknown) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Failed to build report document.'
      );
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  // ---------- Computed Summary ----------

  const workbookCalcs = computeWorkbookCalculations(invoices, dailyIncomes);
  const primaryCurrency =
    workbookCalcs.currencySummaries[0]?.currency ||
    invoices[0]?.currency ||
    dailyIncomes[0]?.currency ||
    'USD';
  const primarySummary = workbookCalcs.currencySummaries[0];

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'upload', label: 'Invoices' },
    { id: 'income', label: 'Daily Income' },
    { id: 'excel', label: 'Excel Sheet' },
    { id: 'reports', label: 'Report Document' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 1-row, 3-zone header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 py-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))]">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            LedgerSnap
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-teal-700'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-teal-700" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadExcel()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download Excel (.xlsx)</span>
              <span className="sm:hidden">Excel</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-slate-200 px-6 py-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 ${
                activeTab === item.id
                  ? 'text-teal-700 underline underline-offset-4'
                  : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {notice && (
          <div
            role="status"
            className={`mb-5 flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-sm no-print ${
              notice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {notice.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              )}
              <span>{notice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className="rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[260px_1fr]">
          {/* Left Workspace Rail */}
          <aside className="space-y-5 workspace-rail">
            {/* Calculations Overview */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-xs font-semibold text-slate-900">
                Calculations Overview
              </h2>
              <dl className="mt-3 divide-y divide-slate-100 text-xs">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Invoices Gathered</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {invoices.length}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Subtotal</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {primaryCurrency} {(primarySummary?.subtotal ?? 0).toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Total Tax</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {primaryCurrency} {(primarySummary?.tax ?? 0).toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">Invoices Total</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {primaryCurrency} {(primarySummary?.invoiceTotal ?? 0).toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-600">
                    Daily Income ({dailyIncomes.length})
                  </dt>
                  <dd className="font-mono font-semibold text-green-700 tabular-nums">
                    {primaryCurrency} {(primarySummary?.dailyIncomeTotal ?? 0).toFixed(2)}
                  </dd>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <dt className="font-semibold text-slate-900">Net Balance</dt>
                  <dd
                    className={`font-mono font-semibold tabular-nums ${
                      (primarySummary?.netBalance ?? 0) >= 0
                        ? 'text-teal-700'
                        : 'text-red-700'
                    }`}
                  >
                    {primaryCurrency} {(primarySummary?.netBalance ?? 0).toFixed(2)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Export & Report Shortcuts */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-900">
                Exports &amp; Reports
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('excel')}
                className="flex h-9 w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <span className="flex items-center gap-2">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700" />
                  Excel Workbook
                </span>
                <span className="font-mono text-[11px] text-slate-500">.xlsx</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className="flex h-9 w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <span className="flex items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-teal-700" />
                  Quarterly / Annual Report
                </span>
                <span className="font-mono text-[11px] text-slate-500">.docx</span>
              </button>
            </div>

            {/* Supported Formats */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Calculator className="h-3.5 w-3.5 text-teal-700" />
                Supported Files
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Enter your invoice details and LedgerSnap calculates subtotals, tax and totals for you. Everything stays on this device.
              </p>
            </div>
          </aside>

          {/* Main Active Viewport */}
          <main className="min-w-0">
            {activeTab === 'upload' && (
              <UploadExtractView
                invoices={invoices}
                selectedInvoiceId={selectedInvoiceId}
                onSelectInvoice={setSelectedInvoiceId}
                onAddManualInvoice={handleAddManualInvoice}
                onUpdateInvoice={handleUpdateInvoice}
                onRemoveInvoice={handleRemoveInvoice}
                onDownloadExcel={() => handleDownloadExcel()}
              />
            )}

            {activeTab === 'income' && (
              <DailyIncomeView
                entries={dailyIncomes}
                onAddEntry={handleAddDailyIncome}
                onUpdateEntry={handleUpdateDailyIncome}
                onDeleteEntry={handleDeleteDailyIncomePrompt}
                onDownloadExcel={() => handleDownloadExcel()}
              />
            )}

            {activeTab === 'excel' && (
              <ExcelWorkbookView
                invoices={invoices}
                dailyIncomes={dailyIncomes}
                onDownloadWorkbook={handleDownloadExcel}
                onGoToInvoices={() => setActiveTab('upload')}
              />
            )}

            {activeTab === 'reports' && (
              <DocsReportsView
                invoices={invoices}
                dailyIncomes={dailyIncomes}
                createdReports={createdReports}
                isGeneratingDoc={isGeneratingDoc}
                onGenerateReportDoc={handleGenerateReportDoc}
              />
            )}
          </main>
        </div>
      </div>

      {/* Confirmation Dialogs */}
      <ConfirmActionModal
        action={confirmAction}
        onClose={() => setConfirmAction(null)}
      />
    </div>
  );
}
