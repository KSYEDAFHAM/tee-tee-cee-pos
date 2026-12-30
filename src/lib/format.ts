export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINR(value: number, showSymbol = false): string {
  const num = Number(value) || 0;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return showSymbol ? `₹${formatted}` : formatted;
}

export function formatQty(value: number): string {
  const num = Number(value) || 0;
  return Number.isInteger(num)
    ? String(num)
    : num.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

export function formatDateDDMMYYYY(isoDate: string): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}-${m}-${y}`;
}

export function todayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function getFinancialYear(isoDate: string): string {
  const parts = (isoDate || todayISO()).slice(0, 10).split("-").map(Number);
  const year = parts[0] || new Date().getFullYear();
  const month = parts[1] || new Date().getMonth() + 1;
  const fyStart = month >= 4 ? year : year - 1;
  const fyEnd = fyStart + 1;
  return `${String(fyStart).slice(-2)}-${String(fyEnd).slice(-2)}`;
}

export function formatInvoiceTypeLabel(type: string): string {
  if (type === "B2B") return "B To B";
  if (type === "B2C") return "B To C";
  return type;
}

export interface LineCalcInput {
  qty: number;
  rate: number; // GST-exclusive
  tax_rate: number;
}

export interface LineCalcOutput {
  taxable_amount: number;
  gst_amount: number;
  line_total: number;
}

export function calculateLineItem(input: LineCalcInput): LineCalcOutput {
  const qty = Number(input.qty) || 0;
  const rate = Number(input.rate) || 0;
  const taxRate = Number(input.tax_rate) || 0;
  const taxable_amount = round2(qty * rate);
  const gst_amount = round2((taxable_amount * taxRate) / 100);
  const line_total = round2(taxable_amount + gst_amount);
  return { taxable_amount, gst_amount, line_total };
}

export function calculateInvoiceTotals(
  items: LineCalcInput[],
  applyRoundOff = true
) {
  let taxable_total = 0;
  let gst_total = 0;
  let subtotal = 0;
  for (const item of items) {
    const calc = calculateLineItem(item);
    taxable_total += calc.taxable_amount;
    gst_total += calc.gst_amount;
    subtotal += calc.line_total;
  }
  taxable_total = round2(taxable_total);
  gst_total = round2(gst_total);
  subtotal = round2(subtotal);
  const grand_total = applyRoundOff ? Math.round(subtotal) : subtotal;
  const round_off = round2(grand_total - subtotal);
  return { taxable_total, gst_total, subtotal, round_off, grand_total };
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t]}${o ? ` ${ONES[o]}` : ""}`;
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundred = Math.floor(num / 100);
  const rest = num % 100;

  if (crore) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));
  return parts.join(" ");
}

export function amountInWordsINR(amount: number): string {
  const safe = Math.max(0, round2(Number(amount) || 0));
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  let words = `Rupees ${integerToIndianWords(rupees)}`;
  if (paise > 0) {
    words += ` and ${twoDigitsToWords(paise)} Paise`;
  }
  return `${words} Only`;
}
