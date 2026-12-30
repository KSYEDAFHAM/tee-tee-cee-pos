"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Customer, Invoice, Payment, PaymentMode } from "@/lib/types";
import { formatDateDDMMYYYY, formatINR, todayISO } from "@/lib/format";

interface LedgerEntry {
  key: string;
  date: string;
  created_at: string;
  kind: "opening" | "invoice" | "payment";
  title: string;
  subtitle: string;
  debit: number;
  credit: number;
  invoice_id?: string;
  payment_id?: string;
}

export default function CustomerLedgerPage() {
  const params = useParams<{ id: string }>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);

  const [payDate, setPayDate] = useState(todayISO());
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("Cash");
  const [payRef, setPayRef] = useState("");
  const [payNote, setPayNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const [custRes, invRes, payRes, profRes] = await Promise.all([
      supabase.from("customers").select("*").eq("id", params.id).single(),
      supabase
        .from("invoices")
        .select("*")
        .eq("customer_id", params.id)
        .order("invoice_date")
        .order("created_at"),
      supabase
        .from("payments")
        .select("*")
        .eq("customer_id", params.id)
        .order("payment_date")
        .order("created_at"),
      user
        ? supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    setCustomer((custRes.data as Customer) || null);
    setInvoices((invRes.data as Invoice[]) || []);
    setPayments((payRes.data as Payment[]) || []);
    setIsOwner(profRes.data?.role === "owner");
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [params.id]);

  const { entries, totalBilled, totalPaid, closingBalance } = useMemo(() => {
    const list: LedgerEntry[] = [];
    const opening = Number(customer?.opening_balance || 0);
    if (opening !== 0) {
      list.push({
        key: "opening",
        date: "0000-01-01",
        created_at: "",
        kind: "opening",
        title: "Opening Balance",
        subtitle: "Previous balance carried forward",
        debit: opening > 0 ? opening : 0,
        credit: opening < 0 ? Math.abs(opening) : 0,
      });
    }

    for (const inv of invoices) {
      list.push({
        key: `inv-${inv.id}`,
        date: inv.invoice_date,
        created_at: inv.created_at,
        kind: "invoice",
        title: `Invoice ${inv.invoice_no}`,
        subtitle: `${inv.invoice_type}${inv.vehicle_number ? ` • ${inv.vehicle_number}` : ""}`,
        debit: Number(inv.grand_total || 0),
        credit: 0,
        invoice_id: inv.id,
      });
    }

    for (const p of payments) {
      list.push({
        key: `pay-${p.id}`,
        date: p.payment_date,
        created_at: p.created_at,
        kind: "payment",
        title: `Payment (${p.mode})`,
        subtitle: [p.reference_no, p.notes].filter(Boolean).join(" • ") || "Received",
        debit: 0,
        credit: Number(p.amount || 0),
        payment_id: p.id,
      });
    }

    list.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.created_at.localeCompare(b.created_at);
    });

    let running = 0;
    const withBalance = list.map((e) => {
      running += e.debit - e.credit;
      return { ...e, balance: running };
    });

    const totalBilled = invoices.reduce((s, i) => s + Number(i.grand_total || 0), 0);
    const totalPaid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    return {
      entries: withBalance,
      totalBilled,
      totalPaid,
      closingBalance: running,
    };
  }, [customer, invoices, payments]);

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (!amt || amt <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.from("payments").insert({
        customer_id: params.id,
        payment_date: payDate,
        amount: amt,
        mode: payMode,
        reference_no: payRef.trim(),
        notes: payNote.trim(),
      });
      if (err) throw err;
      setPayAmount("");
      setPayRef("");
      setPayNote("");
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not record payment.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    if (!window.confirm("Delete this payment entry?")) return;
    const supabase = createClient();
    const { error: err } = await supabase
      .from("payments")
      .delete()
      .eq("id", paymentId);
    if (err) {
      alert(err.message);
      return;
    }
    await load();
  };

  if (loading) {
    return (
      <div className="flex h-60 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading customer ledger...
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        Customer not found.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/customers"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Customers
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Statement
          </button>
        </div>
        <Link
          href="/invoices/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#27247b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e1b63]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Invoice
        </Link>
      </div>

      {/* Customer Summary Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm print:border-black print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{customer.name}</h1>
            <p className="text-xs text-slate-500">
              {customer.address || "No address"}
              {customer.phone ? ` • Ph: ${customer.phone}` : ""}
              {customer.gstin ? ` • GSTIN: ${customer.gstin}` : ""}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 text-right">
            <div>
              <div className="text-[11px] uppercase text-slate-500">Total Billed</div>
              <div className="text-sm font-bold tabular-nums text-slate-900">
                {formatINR(totalBilled, true)}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase text-slate-500">Total Paid</div>
              <div className="text-sm font-bold tabular-nums text-emerald-700">
                {formatINR(totalPaid, true)}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase text-slate-500">Balance</div>
              <div
                className={`text-base font-extrabold tabular-nums ${
                  closingBalance > 0.01
                    ? "text-amber-700"
                    : closingBalance < -0.01
                      ? "text-emerald-700"
                      : "text-slate-600"
                }`}
              >
                {closingBalance > 0.01
                  ? `${formatINR(closingBalance, true)} Due`
                  : closingBalance < -0.01
                    ? `${formatINR(Math.abs(closingBalance), true)} Adv`
                    : "Settled"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Record Payment Form */}
      <form
        onSubmit={handleAddPayment}
        className="no-print rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm"
      >
        <h2 className="mb-3 text-sm font-bold text-emerald-900">
          Record Advance / Partial / Full Payment
        </h2>
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="date"
            required
            value={payDate}
            onChange={(e) => setPayDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="Amount (₹) *"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
          />
          <select
            value={payMode}
            onChange={(e) => setPayMode(e.target.value as PaymentMode)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
            <option value="Bank">Bank</option>
          </select>
          <input
            type="text"
            placeholder="Ref / UTR / Note"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Payment
          </button>
        </div>
        {closingBalance > 0 && (
          <button
            type="button"
            onClick={() => setPayAmount(String(closingBalance.toFixed(2)))}
            className="mt-2 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            Fill pending due ({formatINR(closingBalance, true)})
          </button>
        )}
      </form>

      {/* Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm print:border-black print:shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Particulars</th>
                <th className="px-4 py-2.5 text-right">Billed (+)</th>
                <th className="px-4 py-2.5 text-right">Paid (−)</th>
                <th className="px-4 py-2.5 text-right">Running Bal.</th>
                {isOwner && <th className="no-print px-2 py-2.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td
                    colSpan={isOwner ? 6 : 5}
                    className="p-8 text-center text-sm text-slate-500"
                  >
                    No transactions yet for this customer.
                  </td>
                </tr>
              ) : (
                entries.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-600">
                      {row.kind === "opening" ? "-" : formatDateDDMMYYYY(row.date)}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.invoice_id ? (
                        <Link
                          href={`/invoices/${row.invoice_id}`}
                          className="font-semibold text-[#27247b] hover:underline"
                        >
                          {row.title}
                        </Link>
                      ) : (
                        <span
                          className={
                            row.kind === "payment"
                              ? "font-semibold text-emerald-700"
                              : "font-semibold text-slate-700"
                          }
                        >
                          {row.title}
                        </span>
                      )}
                      <div className="text-[11px] text-slate-500">{row.subtitle}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-900">
                      {row.debit > 0 ? formatINR(row.debit) : "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                      {row.credit > 0 ? formatINR(row.credit) : "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {formatINR(Math.abs(row.balance))}
                      <span className="ml-1 text-[10px] font-semibold text-slate-500">
                        {row.balance > 0.01 ? "DR" : row.balance < -0.01 ? "CR" : ""}
                      </span>
                    </td>
                    {isOwner && (
                      <td className="no-print px-2 py-2.5 text-right">
                        {row.payment_id && (
                          <button
                            type="button"
                            onClick={() => handleDeletePayment(row.payment_id!)}
                            className="rounded p-1 text-red-500 hover:bg-red-50 cursor-pointer"
                            title="Delete payment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
