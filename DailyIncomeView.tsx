import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAILY_INCOME_CATEGORIES,
  DAILY_INCOME_PAYMENT_METHODS,
  SUPPORTED_CURRENCIES,
  type DailyIncomeCategory,
  type DailyIncomeEntry,
  type DailyIncomeInput,
  type DailyIncomePaymentMethod,
} from '../types/invoice';

interface DailyIncomeViewProps {
  entries: DailyIncomeEntry[];
  onAddEntry: (input: DailyIncomeInput) => void;
  onUpdateEntry: (entryId: string, input: DailyIncomeInput) => void;
  onDeleteEntry: (entry: DailyIncomeEntry) => void;
  onDownloadExcel: () => void;
}

function getLocalDateIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadDailyIncomeCsv(entries: DailyIncomeEntry[], fileName: string) {
  const headers = [
    'Date',
    'Source',
    'Category',
    'Payment Method',
    'Currency',
    'Amount',
    'Notes',
  ];
  const rows = entries.map((e) => [
    e.date,
    e.source,
    e.category,
    e.paymentMethod,
    e.currency,
    e.amount.toFixed(2),
    e.notes,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

const SOURCE_SUGGESTIONS = [
  'Daily Store Sales',
  'Online Orders',
  'Client Payment',
  'Service Revenue',
  'Consulting Session',
  'POS Register Close',
  'Subscription Payout',
];

export const DailyIncomeView: React.FC<DailyIncomeViewProps> = ({
  entries,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onDownloadExcel,
}) => {
  const todayIso = getLocalDateIso(0);
  const yesterdayIso = getLocalDateIso(-1);
  const sourceInputRef = useRef<HTMLInputElement>(null);

  // Entry form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState<string>(todayIso);
  const [source, setSource] = useState<string>('');
  const [category, setCategory] = useState<DailyIncomeCategory>('Product Sales');
  const [paymentMethod, setPaymentMethod] =
    useState<DailyIncomePaymentMethod>('Cash');
  const [currency, setCurrency] = useState<string>(entries[0]?.currency || 'USD');
  const [amountStr, setAmountStr] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Ledger filters & view mode
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [ledgerMode, setLedgerMode] = useState<'entries' | 'byDay'>('entries');

  const primaryCurrency = entries[0]?.currency || currency || 'USD';

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const entry of entries) {
      if (entry.date.length >= 7) {
        months.add(entry.date.slice(0, 7));
      }
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (monthFilter !== 'all' && !entry.date.startsWith(monthFilter)) {
        return false;
      }
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const haystack =
          `${entry.date} ${entry.source} ${entry.category} ${entry.paymentMethod} ${entry.notes}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [entries, monthFilter, categoryFilter, searchQuery]);

  const dailySummaryRows = useMemo(() => {
    const grouped = new Map<
      string,
      {
        date: string;
        count: number;
        total: number;
        currency: string;
        sources: string[];
      }
    >();

    for (const entry of filteredEntries) {
      const existing = grouped.get(entry.date);
      if (existing) {
        existing.count += 1;
        existing.total += entry.amount;
        if (!existing.sources.includes(entry.source)) {
          existing.sources.push(entry.source);
        }
      } else {
        grouped.set(entry.date, {
          date: entry.date,
          count: 1,
          total: entry.amount,
          currency: entry.currency,
          sources: [entry.source],
        });
      }
    }

    return Array.from(grouped.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }, [filteredEntries]);

  const kpis = useMemo(() => {
    const currentMonth = todayIso.slice(0, 7);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentQ = Math.floor(now.getMonth() / 3);
    const qStartMonth = currentQ * 3 + 1;
    const qEndMonth = qStartMonth + 2;

    let todayTotal = 0;
    let todayCount = 0;
    let monthTotal = 0;
    const monthDays = new Set<string>();
    let quarterTotal = 0;
    let filteredTotal = 0;

    for (const entry of entries) {
      if (entry.date === todayIso) {
        todayTotal += entry.amount;
        todayCount += 1;
      }
      if (entry.date.startsWith(currentMonth)) {
        monthTotal += entry.amount;
        monthDays.add(entry.date);
      }
      const match = entry.date.match(/^(\d{4})-(\d{2})-/);
      if (match) {
        const yr = Number(match[1]);
        const mo = Number(match[2]);
        if (yr === currentYear && mo >= qStartMonth && mo <= qEndMonth) {
          quarterTotal += entry.amount;
        }
      }
    }

    for (const entry of filteredEntries) {
      filteredTotal += entry.amount;
    }

    return {
      todayTotal,
      todayCount,
      monthTotal,
      monthDayCount: monthDays.size,
      quarterTotal,
      quarterLabel: `Q${currentQ + 1} ${currentYear}`,
      filteredTotal,
      monthLabel: now.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
    };
  }, [entries, filteredEntries, todayIso]);

  const resetForm = (keepDate = true) => {
    setEditingId(null);
    if (!keepDate) setDate(todayIso);
    setSource('');
    setAmountStr('');
    setNotes('');
    setFormError(null);
  };

  const handleStartEdit = (entry: DailyIncomeEntry) => {
    setEditingId(entry.id);
    setDate(entry.date);
    setSource(entry.source);
    setCategory(entry.category);
    setPaymentMethod(entry.paymentMethod);
    setCurrency(entry.currency);
    setAmountStr(String(entry.amount));
    setNotes(entry.notes);
    setFormError(null);
    sourceInputRef.current?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const numericAmount = Number(amountStr);
    if (!date) {
      setFormError('Please select a date.');
      return;
    }
    if (!source.trim()) {
      setFormError('Please enter an income source or description.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Please enter an amount greater than 0.');
      return;
    }
    const cleanCurrency = currency.trim().toUpperCase();
    if (!/^[A-Z]{3,5}$/.test(cleanCurrency)) {
      setFormError('Currency must be a 3–5 letter code (e.g. USD).');
      return;
    }

    const payload: DailyIncomeInput = {
      date,
      source: source.trim(),
      category,
      paymentMethod,
      currency: cleanCurrency,
      amount: Number(numericAmount.toFixed(2)),
      notes: notes.trim(),
    };

    try {
      if (editingId) {
        onUpdateEntry(editingId, payload);
        resetForm(false);
      } else {
        onAddEntry(payload);
        resetForm(true);
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to save daily income entry.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Daily Income Entry Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              {editingId ? 'Edit Daily Income Entry' : 'Log Daily Income'}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              Record earnings each day. Entries are included automatically in Excel exports and Quarterly/Annual reports.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDate(todayIso)}
              className={`h-8 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                date === todayIso
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDate(yesterdayIso)}
              className={`h-8 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                date === yesterdayIso
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Yesterday
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[150px_1.5fr_1fr_1fr_165px_145px]">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Income Source
              </label>
              <input
                ref={sourceInputRef}
                type="text"
                required
                maxLength={120}
                list="daily-income-sources"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. Daily Store Sales"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
              <datalist id="daily-income-sources">
                {SOURCE_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as DailyIncomeCategory)
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              >
                {DAILY_INCOME_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as DailyIncomePaymentMethod)
                }
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              >
                {DAILY_INCOME_PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Currency
              </label>
              <select
                aria-label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              >
                {!SUPPORTED_CURRENCIES.some((c) => c.code === currency) && currency && (
                  <option value={currency}>{currency}</option>
                )}
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-900">
                Amount
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0.00"
                className="h-10 w-full rounded-lg border border-slate-400 bg-slate-50 px-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shift summary, client reference, or register batch #"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {editingId && (
                <button
                  type="button"
                  onClick={() => resetForm(false)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-teal-700 px-5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                {editingId ? 'Update Entry' : 'Save Daily Income'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">
            Today · <span className="font-mono tabular-nums">{todayIso}</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {primaryCurrency} {kpis.todayTotal.toFixed(2)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {kpis.todayCount} {kpis.todayCount === 1 ? 'entry' : 'entries'} logged today
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">
            This Month · {kpis.monthLabel}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {primaryCurrency} {kpis.monthTotal.toFixed(2)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {kpis.monthDayCount} {kpis.monthDayCount === 1 ? 'day' : 'days'} recorded
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">
            Current Quarter · {kpis.quarterLabel}
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {primaryCurrency} {kpis.quarterTotal.toFixed(2)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Ready for Quarterly Report
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">
            Showing ({filteredEntries.length} of {entries.length})
          </div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-teal-700 tabular-nums">
            {primaryCurrency} {kpis.filteredTotal.toFixed(2)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            Filtered ledger total
          </div>
        </div>
      </div>

      {/* Daily Income Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search source or notes..."
                className="h-9 w-48 sm:w-56 rounded-lg border border-slate-300 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
            >
              <option value="all">All Months</option>
              {availableMonths.map((mo) => (
                <option key={mo} value={mo}>
                  {mo}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
            >
              <option value="all">All Categories</option>
              {DAILY_INCOME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="Ledger view mode"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            >
              <button
                type="button"
                onClick={() => setLedgerMode('entries')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  ledgerMode === 'entries'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Entries
              </button>
              <button
                type="button"
                onClick={() => setLedgerMode('byDay')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  ledgerMode === 'byDay'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                By Day ({dailySummaryRows.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={filteredEntries.length === 0}
              onClick={() =>
                downloadDailyIncomeCsv(
                  filteredEntries,
                  `daily-income-${todayIso}.csv`
                )
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-slate-600" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={onDownloadExcel}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Download Excel (.xlsx)
            </button>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
              <Calendar className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-slate-900">
              {entries.length === 0
                ? 'No daily income logged yet'
                : 'No entries match your filters'}
            </h2>
            <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
              {entries.length === 0
                ? 'Use the form above to record your first daily income entry. Everything saves automatically in this browser.'
                : 'Try clearing your search or switching the month/category filter.'}
            </p>
            {entries.length === 0 && (
              <button
                type="button"
                onClick={() => sourceInputRef.current?.focus()}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-4 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Today&apos;s Income
              </button>
            )}
          </div>
        ) : ledgerMode === 'byDay' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-36 px-4 py-2.5 font-semibold">Date</th>
                  <th className="w-24 px-4 py-2.5 text-right font-semibold">
                    Entries
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Income Sources</th>
                  <th className="w-40 px-4 py-2.5 text-right font-semibold">
                    Daily Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {dailySummaryRows.map((day) => (
                  <tr key={day.date} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {day.date}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {day.count}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {day.sources.join(' · ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-green-700 tabular-nums whitespace-nowrap">
                      {day.currency} {day.total.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-32 px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Source</th>
                  <th className="w-40 px-4 py-2.5 font-semibold">Category</th>
                  <th className="w-32 px-4 py-2.5 font-semibold">Method</th>
                  <th className="px-4 py-2.5 font-semibold">Notes</th>
                  <th className="w-36 px-4 py-2.5 text-right font-semibold">
                    Amount
                  </th>
                  <th className="w-20 px-3 py-2.5 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={`transition-colors ${
                      editingId === entry.id
                        ? 'bg-teal-50/50'
                        : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {entry.date}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {entry.source}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {entry.category}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                      {entry.paymentMethod}
                    </td>
                    <td
                      className="max-w-[240px] truncate px-4 py-2.5 text-slate-500"
                      title={entry.notes}
                    >
                      {entry.notes || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-green-700 tabular-nums whitespace-nowrap">
                      {entry.currency} {entry.amount.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(entry)}
                        aria-label={`Edit ${entry.source} on ${entry.date}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry)}
                        aria-label={`Delete ${entry.source} on ${entry.date}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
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
      </div>
    </div>
  );
};
