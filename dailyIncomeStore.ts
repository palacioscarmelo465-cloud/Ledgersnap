import {
  DAILY_INCOME_CATEGORIES,
  DAILY_INCOME_PAYMENT_METHODS,
  type DailyIncomeCategory,
  type DailyIncomeEntry,
  type DailyIncomeInput,
  type DailyIncomePaymentMethod,
} from '../types/invoice';

const STORAGE_KEY = 'ledgersnap_daily_incomes_v1';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_PATTERN = /^[A-Z]{3,5}$/;
const MAX_SOURCE_LEN = 120;
const MAX_NOTES_LEN = 300;
const MAX_AMOUNT = 1_000_000_000;

function sanitizeDailyIncomeInput(input: DailyIncomeInput): DailyIncomeInput {
  const date = input.date.trim();
  if (!DATE_PATTERN.test(date)) {
    throw new Error('Please choose a valid date in YYYY-MM-DD format.');
  }

  const source = input.source.trim().slice(0, MAX_SOURCE_LEN);
  if (!source) {
    throw new Error('Please enter an income source or description.');
  }

  const category: DailyIncomeCategory = DAILY_INCOME_CATEGORIES.includes(input.category)
    ? input.category
    : 'Other Income';

  const paymentMethod: DailyIncomePaymentMethod = DAILY_INCOME_PAYMENT_METHODS.includes(
    input.paymentMethod
  )
    ? input.paymentMethod
    : 'Other';

  const currency = input.currency.trim().toUpperCase().slice(0, 5) || 'USD';
  if (!CURRENCY_PATTERN.test(currency)) {
    throw new Error('Currency must be a 3 to 5 letter code (for example, USD).');
  }

  const amount = Number(Number(input.amount).toFixed(2));
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    throw new Error('Amount must be greater than 0.');
  }

  const notes = input.notes.trim().slice(0, MAX_NOTES_LEN);

  return {
    date,
    source,
    category,
    paymentMethod,
    currency,
    amount,
    notes,
  };
}

function sortEntries(entries: DailyIncomeEntry[]): DailyIncomeEntry[] {
  return [...entries].sort((a, b) => {
    if (b.date !== a.date) return b.date.localeCompare(a.date);
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

function persistEntries(entries: DailyIncomeEntry[]): DailyIncomeEntry[] {
  const sorted = sortEntries(entries);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
  } catch (err) {
    console.error('Failed to persist daily income entries to localStorage:', err);
  }
  return sorted;
}

export function loadDailyIncomes(): DailyIncomeEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const normalized: DailyIncomeEntry[] = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => {
        const category = DAILY_INCOME_CATEGORIES.includes(
          item.category as DailyIncomeCategory
        )
          ? (item.category as DailyIncomeCategory)
          : 'Other Income';
        const paymentMethod = DAILY_INCOME_PAYMENT_METHODS.includes(
          item.paymentMethod as DailyIncomePaymentMethod
        )
          ? (item.paymentMethod as DailyIncomePaymentMethod)
          : 'Other';

        return {
          id: String(item.id || crypto.randomUUID()),
          date: String(item.date || ''),
          source: String(item.source || ''),
          category,
          paymentMethod,
          currency: String(item.currency || 'USD'),
          amount: Number(item.amount) || 0,
          notes: String(item.notes || ''),
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : undefined,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : undefined,
        };
      })
      .filter((entry) => DATE_PATTERN.test(entry.date) && entry.source.length > 0);

    return sortEntries(normalized);
  } catch (err) {
    console.error('Failed to read daily incomes from localStorage:', err);
    return [];
  }
}

export function createDailyIncome(input: DailyIncomeInput): DailyIncomeEntry[] {
  const sanitized = sanitizeDailyIncomeInput(input);
  const now = new Date().toISOString();
  const nextEntry: DailyIncomeEntry = {
    id: crypto.randomUUID(),
    ...sanitized,
    createdAt: now,
    updatedAt: now,
  };
  const current = loadDailyIncomes();
  return persistEntries([nextEntry, ...current]);
}

export function updateDailyIncome(
  entryId: string,
  input: DailyIncomeInput
): DailyIncomeEntry[] {
  const sanitized = sanitizeDailyIncomeInput(input);
  const now = new Date().toISOString();
  const current = loadDailyIncomes();
  const updated = current.map((entry) =>
    entry.id === entryId
      ? {
          ...entry,
          ...sanitized,
          updatedAt: now,
        }
      : entry
  );
  return persistEntries(updated);
}

export function deleteDailyIncome(entryId: string): DailyIncomeEntry[] {
  const current = loadDailyIncomes();
  return persistEntries(current.filter((entry) => entry.id !== entryId));
}
