"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  BusinessSettings,
  Customer,
  Invoice,
  InvoiceItem,
  Product,
} from "@/lib/types";
import {
  amountInWordsINR,
  calculateInvoiceTotals,
  calculateLineItem,
  formatINR,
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

function makeEmptyItem(defaultTax = "18"): DraftItem {
  return {
    key: crypto.randomUUID(),
    product_id: "",
    category: "HOLLOW BRICKS",
    item_name: "",
    hsn_code: "",
    unit: "Nos",
    qty: "",
    rate: "",
    tax_rate: defaultTax,
  };
}

export default function EditInvoicePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [original, setOriginal] = useState<Invoice | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [invoiceDate, setInvoiceDate] = useState("");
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
  const [items, setItems] = useState<DraftItem[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const supabase = createClient();
        const [invRes, itemsRes, setRes, custRes, prodRes] = await Promise.all([
          supabase.from("invoices").select("*").eq("id", params.id).single(),
          supabase
            .from("invoice_items")
            .select("*")
            .eq("invoice_id", params.id)
            .order("line_no"),
          supabase.from("business_settings").select("*").eq("id", 1).maybeSingle(),
          supabase.from("customers").select("*").order("name"),
          supabase
            .from("products")
            .select("*")
            .eq("active", true)
            .order("category")
            .order("name"),
        ]);

        if (invRes.error) throw invRes.error;
        const inv = invRes.data as Invoice;
        setOriginal(inv);
        setSettings((setRes.data as BusinessSettings) || null);
        setCustomers((custRes.data as Customer[]) || []);
        setProducts((prodRes.data as Product[]) || []);

        setInvoiceDate(inv.invoice_date);
        setSelectedCustomerId(inv.customer_id || "");
        setCustomerName(inv.customer_name || "");
        setCustomerAddress(inv.customer_address || "");
        setCustomerPhone(inv.customer_phone || "");
        setCustomerGstin(inv.customer_gstin || "");
        setStateName(inv.state_name || "Kerala");
        setStateCode(inv.state_code || "32");
        setVehicleNumber(inv.vehicle_number || "");
        setDeliveryAddress(inv.delivery_address || "");
        setNotes(inv.notes || "");
        setApplyRoundOff(
          Number(inv.round_off) !== 0 ||
            Number(inv.grand_total) === Math.round(Number(inv.subtotal))
        );

        const loadedItems = ((itemsRes.data as InvoiceItem[]) || []).map((it) => ({
          key: it.id || crypto.randomUUID(),
          product_id: it.product_id || "",
          category: it.category || "",
          item_name: it.item_name || "",
          hsn_code: it.hsn_code || "",
          unit: it.unit || "Nos",
          qty: String(it.qty),
          rate: String(it.rate),
          tax_rate: String(it.tax_rate),
        }));
        setItems(loadedItems.length > 0 ? loadedItems : [makeEmptyItem()]);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Could not load invoice.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [params.id]);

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
  };

  const handleStateChange = (code: string) => {
    setStateCode(code);
    const st = INDIAN_STATES.find((s) => s.code === code);
    if (st) setStateName(st.name);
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
      hsn_code: prod.hsn_code || "",
      unit: prod.unit,
      rate: String(prod.rate),
      tax_rate: String(prod.tax_rate),
    });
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

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("update_invoice_atomic", {
        p_invoice_id: params.id,
        p_invoice: {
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
        },
        p_items: validItems.map((it) => ({
          product_id: it.product_id || null,
          category: it.category.trim(),
          item_name: it.item_name.trim(),
          hsn_code: it.hsn_code.trim(),
          unit: it.unit.trim() || "Nos",
          qty: parseFloat(it.qty) || 0,
          rate: parseFloat(it.rate) || 0,
          tax_rate: parseFloat(it.tax_rate) || 0,
        })),
      });

      if (rpcError) throw rpcError;
      router.push(`/invoices/${params.id}`);
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to update invoice."
      );
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-60 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading invoice...
      </div>
    );
  }

  if (!original) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || "Invoice not found."}
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-1">
            <Link
              href={`/invoices/${original.id}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#27247b]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to invoice
            </Link>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Edit Invoice{" "}
            <span className="text-[#27247b]">{original.invoice_no}</span>
          </h1>
          <p className="text-xs text-slate-500">
            Type: <strong>{original.invoice_type}</strong> • FY:{" "}
            <strong>{original.financial_year}</strong> • Invoice number is preserved
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Invoice & Customer Details */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-900">
          Invoice &amp; Customer Details
        </h2>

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
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Customer GSTIN
            </label>
            <input
              type="text"
              value={customerGstin}
              onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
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
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#27247b]"
            />
          </div>
        </div>
      </div>

      {/* Items */}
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
                makeEmptyItem(String(settings?.default_tax_rate ?? 18)),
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
                    Taxable:{" "}
                    <strong className="text-slate-900">
                      {formatINR(calc.taxable_amount, true)}
                    </strong>
                  </span>
                  <span>
                    GST ({item.tax_rate || 0}%):{" "}
                    <strong className="text-slate-900">
                      {formatINR(calc.gst_amount, true)}
                    </strong>
                  </span>
                  <span>
                    Line Total:{" "}
                    <strong className="text-[#27247b]">
                      {formatINR(calc.line_total, true)}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Notes + Totals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Internal Notes (optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Corrected quantity / updated vehicle number"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <p className="mt-3 text-xs text-slate-500">
            Payments already recorded in the Customer Ledger are kept intact and not altered when editing this invoice.
          </p>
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

          <div className="mt-4 flex gap-2">
            <Link
              href={`/invoices/${original.id}`}
              className="flex flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#27247b] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1e1b63] disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
