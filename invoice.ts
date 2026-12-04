export type ExtractionEngine = 'manual';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ExtractedInvoice {
  id: string;
  fileName: string;
  mimeType: string;
  previewUrl?: string;
  ocrEngine: ExtractionEngine;
  extractedAt: string;

  // Extracted structured fields
  vendorName: string;
  vendorEmail: string;
  invoiceNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  currency: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  paymentTerms: string;
  category: string;
  notes: string;
  confidenceNote: string;
  rawText: string;
  lineItems: InvoiceLineItem[];
}

export interface ConfirmActionState {
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  variant?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
}

export type ReportPeriodType = 'annual' | 'quarterly';
export type QuarterOption = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface ReportEntityInfo {
  entityName: string;
  entityType: string;
  taxId: string;
  preparedBy: string;
  accountingBasis: 'Accrual' | 'Cash';
  currency: string;
}

export interface ReportIncomeEntry {
  id: string;
  source: string;
  notes: string;
  amount: number;
}

export interface ReportDeductionEntry {
  id: string;
  category: string;
  description: string;
  invoiceNumber: string;
  date: string;
  amount: number;
  deductiblePct: number;
}

export interface ReportTaxSettings {
  incomeTaxRatePct: number;
  selfEmploymentTaxRatePct: number;
  taxCredits: number;
  estimatedPaymentsPaid: number;
}

export interface FinancialReportPayload {
  title: string;
  periodType: ReportPeriodType;
  periodLabel: string;
  periodDateRange: string;
  entity: ReportEntityInfo;
  incomeItems: ReportIncomeEntry[];
  deductionItems: ReportDeductionEntry[];
  taxSettings: ReportTaxSettings;
}

export interface GeneratedReportRecord {
  id: string;
  fileName: string;
  title: string;
  periodType: ReportPeriodType;
  periodLabel: string;
  createdAt: string;
  grossIncome: number;
  totalDeductions: number;
  netProfitLoss: number;
  estimatedTaxDue: number;
  currency: string;
}

export const DAILY_INCOME_CATEGORIES = [
  'Product Sales',
  'Service Revenue',
  'Consulting',
  'Subscriptions',
  'Tips & Gratuity',
  'Other Income',
] as const;

export type DailyIncomeCategory = (typeof DAILY_INCOME_CATEGORIES)[number];

export const DAILY_INCOME_PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'Card',
  'Digital Wallet',
  'Check',
  'Other',
] as const;

export type DailyIncomePaymentMethod = (typeof DAILY_INCOME_PAYMENT_METHODS)[number];

export interface DailyIncomeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  source: string;
  category: DailyIncomeCategory;
  paymentMethod: DailyIncomePaymentMethod;
  currency: string;
  amount: number;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DailyIncomeInput {
  date: string;
  source: string;
  category: DailyIncomeCategory;
  paymentMethod: DailyIncomePaymentMethod;
  currency: string;
  amount: number;
  notes: string;
}

export interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyOption[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'PHP', symbol: '₱', name: 'Philippine Peso' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'KRW', symbol: '₩', name: 'South Korean Won' },
  { code: 'CNY', symbol: 'CN¥', name: 'Chinese Yuan' },
  { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar' },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit' },
  { code: 'THB', symbol: '฿', name: 'Thai Baht' },
  { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah' },
  { code: 'VND', symbol: '₫', name: 'Vietnamese Dong' },
  { code: 'TWD', symbol: 'NT$', name: 'New Taiwan Dollar' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
  { code: 'SEK', symbol: 'kr', name: 'Swedish Krona' },
  { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone' },
  { code: 'DKK', symbol: 'kr', name: 'Danish Krone' },
  { code: 'PLN', symbol: 'zł', name: 'Polish Zloty' },
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira' },
] as const;
