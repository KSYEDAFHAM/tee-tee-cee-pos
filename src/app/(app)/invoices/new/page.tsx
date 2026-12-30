"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, UserPlus, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  BusinessSettings,
  Customer,
  InvoiceCounter,
  InvoiceType,
  PaymentMode,
  Product,
} from "@/lib/types";
import {
  amountInWordsINR,
  calculateInvoiceTotals,
  calculateLineItem,
  formatINR,
  getFinancialYear,
  todayISO,
} from "@/lib/format";
import { INDIAN_STATES } from "@/lib/states";

interface DraftItem {
  key: string;
  product_id: string;
  category: string;
  item_name: string;
  hsn_code: string;
  unit: string;
  qty: string;
  rate: string; // GST-exclusive
  tax_rate: string;
}

function makeEmptyItem(defaultHsn = "", defaultTax = "18"): DraftItem {
  return {
    key: crypto.randomUUID(),
    product_id: "",
    category: "HOLLOW BRICKS",
    item_name: "",
    hsn_code: defaultHsn,
    unit: "Nos",
    qty: "",
    rate: "",
    tax_rate: defaultTax,
  };
}

export default function NewInvoicePage() {
  const router = useRouter();
  const [loadingInit, setLoadingInit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [counters, setCounters] = useState<InvoiceCounter[]>([]);

  // Invoice header state
  const [invoiceType, setInvoiceType] = useState<InvoiceType>("B2C");
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerGstin, setCustomerGstin] = useState("");
  const [stateName, setStateName] = useState("Kerala");
  const [stateCode, setStateCode] = useState("32");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [applyRoundOff, setApplyRoundOff] = useState(true);

  // Quick-add customer modal
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustAddress, setNewCustAddress] = useState("");
  const [newCustGstin, setNewCustGstin] = useState("");
  const [newCustSaving, setNewCustSaving] = useState(false);

  // Items
  const [items, setItems] = useState<DraftItem[]>([makeEmptyItem()]);

  // Optional initial payment (recorded directly into Customer Khata)
  const [recordPayment, setRecordPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("Cash");
  const [paymentRef, setPaymentRef] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const supabase = createClient();
        const [setRes, custRes, prodRes, cntRes] = await Promise.all([
          supabase.from("business_settings").select("*").eq("id", 1).maybeSingle(),
          supabase.from("customers").select("*").order("name"),
          supabase.from("products").select("*").eq("active", true).order("category").order("name"),
          supabase.from("invoice_counters").select("*"),
        ]);
        if (setRes.data) {
          setSettings(setRes.data as BusinessSettings);
          setStateName(setRes.data.state_name || "Kerala");
          setStateCode(setRes.data.state_code || "32");
          setItems([
            makeEmptyItem(
              "",
              String(setRes.data.default_tax_rate ?? 18)
            ),
          ]);
        }
        setCustomers((custRes.data as Customer[]) || []);
        setProducts((prodRes.data as Product[]) || []);
        setCounters((cntRes.data as InvoiceCounter[]) || []);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load data.");
      } finally {
        setLoadingInit(false);
      }
    };
    load();
  }, []);

  const fy = useMemo(() => getFinancialYear(invoiceDate), [invoiceDate]);

  const previewInvoiceNo = useMemo(() => {
    const row = counters.find(
      (c) => c.invoice_type === invoiceType && c.financial_year === fy
    );
    const nextNum = row ? row.next_number : 1;
    return `${invoiceType}/${nextNum}/${fy}`;
  }, [counters, invoiceType, fy]);

  const totals = useMemo(() => {
    return calculateInvoiceTotals(
      items.map((it) => ({
        qty: parseFloat(it.qty) || 0,
        rate: parseFloat(it.rate) || 0,
        tax_rate: parseFloat(it.tax_rate) || 0,
      })),
      applyRoundOff
    );
  }, [items, applyRoundOff]);

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const cust = customers.find((c) => c.id === custId);
    if (!cust) return;
    setCustomerName(cust.name);
    setCustomerAddress(cust.address || "");
    setCustomerPhone(cust.phone || "");
    setCustomerGstin(cust.gstin || "");
    setStateName(cust.state_name || "Kerala");
    setStateCode(cust.state_code || "32");
    setInvoiceType(cust.customer_type || (cust.gstin ? "B2B" : "B2C"));
  };

  const handleQuickCreateCustomer = async () => {
    if (!newCustName.trim()) return;
    setNewCustSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from("customers")
        .insert({
          name: newCustName.trim(),
          phone: newCustPhone.trim(),
          address: newCustAddress.trim(),
          gstin: newCustGstin.trim().toUpperCase(),
          state_name: stateName,
          state_code: stateCode,
          customer_type: invoiceType,
        })
        .select("*")
        .single();
      if (err) throw err;
      const created = data as Customer;
      setCustomers((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setSelectedCustomerId(created.id);
      setCustomerName(created.name);
      setCustomerAddress(created.address || "");
      setCustomerPhone(created.phone || "");
      setCustomerGstin(created.gstin || "");
      setShowNewCustomer(false);
      setNewCustName("");
      setNewCustPhone("");
      setNewCustAddress("");
      setNewCustGstin("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not add customer.");
    } finally {
      setNewCustSaving(false);
    }
  };

  const updateItem = (key: string, patch: Partial<DraftItem>) => {
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, ...patch } : it))
    );
  };

  const handleProductPick = (key: string, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      updateItem(key, { product_id: "" });
      return;
    }
    updateItem(key, {
      product_id: prod.id,
      category: prod.category,
      item_name: prod.name,
      hsn_code: prod.hsn_code,
      unit: prod.unit,
      rate: String(prod.rate),
      tax_rate: String(prod.tax_rate),
    });
  };

  const handleStateChange = (code: string) => {
    setStateCode(code);
    const st = INDIAN_STATES.find((s) => s.code === code);
    if (st) setStateName(st.name);
    if (settings && code !== settings.state_code) {
      setInvoiceType("IGST");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim()) {
      setError("Please enter or select a customer name.");
      return;
    }

    const validItems = items.filter(
      (it) => it.item_name.trim() && (parseFloat(it.qty) || 0) > 0
    );
    if (validItems.length === 0) {
      setError("Add at least one item with a valid name and quantity.");
      return;
    }

    if (recordPayment && (parseFloat(paymentAmount) || 0) > 0 && !selectedCustomerId) {
      setError(
        "To record a payment into a customer's ledger, select or add a saved customer first."
      );
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      // Auto-create customer record if user typed a new name and wants payment tracked
      const payloadInvoice = {
        invoice_type: invoiceType,
        invoice_date: invoiceDate,
        customer_id: selectedCustomerId || null,
        customer_name: customerName.trim(),
        customer_address: customerAddress.trim(),
        customer_phone: customerPhone.trim(),
        customer_gstin: customerGstin.trim().toUpperCase(),
        state_name: stateName,
        state_code: stateCode,
        vehicle_number: vehicleNumber.trim().toUpperCase(),
        delivery_address: deliveryAddress.trim(),
        notes: notes.trim(),
        apply_round_off: applyRoundOff,
      };

      const payloadItems = validItems.map((it) => ({
        product_id: it.product_id || null,
        category: it.category.trim(),
        item_name: it.item_name.trim(),
        hsn_code: it.hsn_code.trim(),
        unit: it.unit.trim() || "Nos",
        qty: parseFloat(it.qty) || 0,
        rate: parseFloat(it.rate) || 0,
        tax_rate: parseFloat(it.tax_rate) || 0,
      }));

      const payloadPayment =
        recordPayment && (parseFloat(paymentAmount) || 0) > 0
          ? {
              amount: parseFloat(paymentAmount),
              mode: paymentMode,
              payment_date: invoiceDate,
              reference_no: paymentRef.trim(),
            }
          : null;

      const { data, error: rpcError } = await supabase.rpc(
        "create_invoice_atomic",
        {
          p_invoice: payloadInvoice,
          p_items: payloadItems,
          p_initial_payment: payloadPayment,
        }
      );

      if (rpcError) throw rpcError;
      router.push(`/invoices/${data.id}`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to save invoice."
      );
      setSaving(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="flex h-60 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading billing form...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">New Tax Invoice</h1>
          <p className="text-xs text-slate-500">
            GST-exclusive rate entry • Single GST column • Next preview:{" "}
            <strong className="text-[#27247b]">{previewInvoiceNo}</strong>
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          {(["B2C", "B2B", "IGST"] as InvoiceType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setInvoiceType(t)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                invoiceType === t
                  ? "bg-[#27247b] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Invoice & Customer Details */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Invoice &amp; Customer Details
          </h2>
          <button
            type="button"
            onClick={() => setShowNewCustomer((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#27247b]/30 bg-[#27247b]/5 px-2.5 py-1 text-xs font-semibold text-[#27247b] hover:bg-[#27247b]/10 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Quick Add Customer
          </button>
        </div>

        {showNewCustomer && (
          <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                placeholder="Customer / Firm Name *"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={newCustPhone}
                onChange={(e) => setNewCustPhone(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Address"
                value={newCustAddress}
                onChange={(e) => setNewCustAddress(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="GSTIN (optional)"
                value={newCustGstin}
                onChange={(e) => setNewCustGstin(e.target.value.toUpperCase())}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase"
              />
            </div>
            <div className="mt-2.5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={newCustSaving || !newCustName.trim()}
                onClick={handleQuickCreateCustomer}
                className="inline-flex items-center gap-1 rounded-lg bg-[#27247b] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {newCustSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                Save &amp; Select
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Saved Customer
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            >
              <option value="">-- Walk-in / Manual --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.phone ? `(${c.phone})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Invoice Date *
            </label>
            <input
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Vehicle Number
            </label>
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="e.g., KL 10 AB 1234"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#27247b]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              State &amp; Code
            </label>
            <select
              value={stateCode}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Billing Name *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer / Business name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Customer Phone
            </label>
            <input
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Customer GSTIN {invoiceType !== "B2C" ? "(Recommended)" : "(Optional)"}
            </label>
            <input
              type="text"
              value={customerGstin}
              onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
              placeholder="32..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-[#27247b]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Delivery Address
            </label>
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Site location (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Billing Address
            </label>
            <input
              type="text"
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="Town / Place"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Items</h2>
            <p className="text-[11px] text-slate-500">
              Enter <strong>GST-exclusive</strong> rate — GST is added on top automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setItems((prev) => [
                ...prev,
                makeEmptyItem(
                  "",
                  String(settings?.default_tax_rate ?? 18)
                ),
              ])
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Item
          </button>
        </div>

        <div className="space-y-3">
          {items.map((item, index) => {
            const calc = calculateLineItem({
              qty: parseFloat(item.qty) || 0,
              rate: parseFloat(item.rate) || 0,
              tax_rate: parseFloat(item.tax_rate) || 0,
            });
            return (
              <div
                key={item.key}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">
                    Item #{index + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) => prev.filter((x) => x.key !== item.key))
                      }
                      className="text-red-500 hover:text-red-700 cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6 lg:grid-cols-12">
                  {products.length > 0 && (
                    <div className="col-span-2 sm:col-span-3 lg:col-span-3">
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Pick Product
                      </label>
                      <select
                        value={item.product_id}
                        onChange={(e) =>
                          handleProductPick(item.key, e.target.value)
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="">-- Custom --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (₹{p.rate})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Category
                    </label>
                    <input
                      type="text"
                      value={item.category}
                      onChange={(e) =>
                        updateItem(item.key, { category: e.target.value })
                      }
                      placeholder="INTERLOCK"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs uppercase"
                    />
                  </div>

                  <div
                    className={`col-span-2 sm:col-span-4 ${
                      products.length > 0 ? "lg:col-span-3" : "lg:col-span-4"
                    }`}
                  >
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Item Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={item.item_name}
                      onChange={(e) =>
                        updateItem(item.key, { item_name: e.target.value })
                      }
                      placeholder="e.g., 4x8x16 SOLID BRICKS"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs uppercase"
                    />
                  </div>

                  <div className="col-span-1 lg:col-span-1">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      HSN
                    </label>
                    <input
                      type="text"
                      value={item.hsn_code}
                      onChange={(e) =>
                        updateItem(item.key, { hsn_code: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs"
                    />
                  </div>

                  <div className="col-span-1 lg:col-span-1">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Qty *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      required
                      value={item.qty}
                      onChange={(e) =>
                        updateItem(item.key, { qty: e.target.value })
                      }
                      placeholder="0"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums"
                    />
                  </div>

                  <div className="col-span-1 lg:col-span-1">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Rate (excl.) *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={item.rate}
                      onChange={(e) =>
                        updateItem(item.key, { rate: e.target.value })
                      }
                      placeholder="0.00"
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums"
                    />
                  </div>

                  <div className="col-span-1 lg:col-span-1">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      GST %
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={item.tax_rate}
                      onChange={(e) =>
                        updateItem(item.key, { tax_rate: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap justify-end gap-4 text-xs text-slate-600 tabular-nums">
                  <span>
                    Taxable: <strong className="text-slate-900">{formatINR(calc.taxable_amount, true)}</strong>
                  </span>
                  <span>
                    GST ({item.tax_rate || 0}%):{" "}
                    <strong className="text-slate-900">{formatINR(calc.gst_amount, true)}</strong>
                  </span>
                  <span>
                    Line Total:{" "}
                    <strong className="text-[#27247b]">{formatINR(calc.line_total, true)}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Totals + Optional Payment */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm font-bold text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={recordPayment}
                onChange={(e) => setRecordPayment(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#27247b]"
              />
              Record Payment Received Now
            </label>
          </div>
          {recordPayment && (
            <div className="mt-3 space-y-3">
              {!selectedCustomerId && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Select a saved customer (or click <strong>Quick Add Customer</strong>) above to record a payment.
                </div>
              )}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder={String(totals.grand_total)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank">Bank</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Reference / Note
                  </label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Optional UTR / Ref"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentAmount(String(totals.grand_total))}
                className="text-xs font-semibold text-[#27247b] hover:underline cursor-pointer"
              >
                Fill full amount ({formatINR(totals.grand_total, true)})
              </button>
            </div>
          )}

          <div className="mt-4">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Internal Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Balance payable after unloading"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-5">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Total Before Tax (Taxable)</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {formatINR(totals.taxable_total, true)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total GST</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {formatINR(totals.gst_total, true)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold tabular-nums text-slate-900">
                {formatINR(totals.subtotal, true)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyRoundOff}
                  onChange={(e) => setApplyRoundOff(e.target.checked)}
                  className="h-3.5 w-3.5 rounded"
                />
                Round off to nearest ₹1
              </label>
              <span className="text-xs font-medium tabular-nums">
                {totals.round_off >= 0 ? "+" : ""}
                {formatINR(totals.round_off)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-lg font-extrabold text-[#27247b]">
              <span>Grand Total</span>
              <span className="tabular-nums">
                {formatINR(totals.grand_total, true)}
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              {amountInWordsINR(totals.grand_total)}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#27247b] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1e1b63] disabled:opacity-60 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>Save Invoice &amp; View PDF</span>
          </button>
        </div>
      </div>
    </form>
  );
}
