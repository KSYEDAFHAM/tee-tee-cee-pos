export type InvoiceType = "B2B" | "B2C" | "IGST";
export type PaymentMode = "Cash" | "UPI" | "Bank";
export type UserRole = "owner" | "staff";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  role: UserRole;
  created_at: string;
}

export interface BusinessSettings {
  id: number;
  business_name: string;
  business_tagline: string;
  address: string;
  phone: string;
  gstin: string;
  state_name: string;
  state_code: string;
  bank_name: string;
  bank_account_no: string;
  bank_ifsc: string;
  terms_and_conditions: string;
  default_hsn: string;
  default_tax_rate: number;
  signatory_label: string;
  updated_at?: string;
}

export interface InvoiceCounter {
  invoice_type: InvoiceType;
  financial_year: string;
  next_number: number;
  updated_at?: string;
}

export interface Customer {
  id: string;
  name: string;
  address: string;
  phone: string;
  gstin: string;
  state_name: string;
  state_code: string;
  customer_type: InvoiceType;
  opening_balance: number;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  category: string;
  name: string;
  hsn_code: string;
  unit: string;
  rate: number; // GST-exclusive
  tax_rate: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  invoice_type: InvoiceType;
  financial_year: string;
  sequence_number: number;
  invoice_no: string;
  invoice_date: string; // YYYY-MM-DD
  customer_id: string | null;
  customer_name: string;
  customer_address: string;
  customer_phone: string;
  customer_gstin: string;
  state_name: string;
  state_code: string;
  vehicle_number: string;
  delivery_address: string;
  taxable_total: number;
  gst_total: number;
  subtotal: number;
  round_off: number;
  grand_total: number;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id: string;
  invoice_id: string;
  product_id: string | null;
  line_no: number;
  category: string;
  item_name: string;
  hsn_code: string;
  unit: string;
  qty: number;
  rate: number; // GST-exclusive
  taxable_amount: number;
  tax_rate: number;
  gst_amount: number;
  line_total: number;
}

export interface InvoiceWithItems extends Invoice {
  items: InvoiceItem[];
}

export interface Payment {
  id: string;
  customer_id: string;
  invoice_id: string | null;
  payment_date: string;
  amount: number;
  mode: PaymentMode;
  reference_no: string;
  notes: string;
  created_by: string | null;
  created_at: string;
}
