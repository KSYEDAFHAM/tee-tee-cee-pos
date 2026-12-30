"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Search, Users, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Customer, InvoiceType } from "@/lib/types";
import { formatINR } from "@/lib/format";
import { INDIAN_STATES } from "@/lib/states";

interface CustomerRow extends Customer {
  total_billed: number;
  total_paid: number;
  balance: number;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    gstin: "",
    state_code: "32",
    customer_type: "B2C" as InvoiceType,
    opening_balance: "0",
  });

  const load = async () => {
    setLoading(true);
    const supabase = createClient();
    const [custRes, invRes, payRes] = await Promise.all([
      supabase.from("customers").select("*").order("name"),
      supabase.from("invoices").select("customer_id, grand_total"),
      supabase.from("payments").select("customer_id, amount"),
    ]);

    const billedMap = new Map<string, number>();
    for (const inv of invRes.data || []) {
      if (!inv.customer_id) continue;
      billedMap.set(
        inv.customer_id,
        (billedMap.get(inv.customer_id) || 0) + Number(inv.grand_total || 0)
      );
    }

    const paidMap = new Map<string, number>();
    for (const p of payRes.data || []) {
      if (!p.customer_id) continue;
      paidMap.set(
        p.customer_id,
        (paidMap.get(p.customer_id) || 0) + Number(p.amount || 0)
      );
    }

    const rows: CustomerRow[] = ((custRes.data as Customer[]) || []).map((c) => {
      const total_billed = billedMap.get(c.id) || 0;
      const total_paid = paidMap.get(c.id) || 0;
      const balance = Number(c.opening_balance || 0) + total_billed - total_paid;
      return { ...c, total_billed, total_paid, balance };
    });

    setCustomers(rows);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (onlyDue && c.balance <= 0.01) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q) ||
        (c.gstin || "").toLowerCase().includes(q)
      );
    });
  }, [customers, search, onlyDue]);

  const totalDue = customers.reduce((s, c) => s + (c.balance > 0 ? c.balance : 0), 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const st = INDIAN_STATES.find((s) => s.code === form.state_code);
      const { error: err } = await supabase.from("customers").insert({
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        state_code: form.state_code,
        state_name: st?.name || "Kerala",
        customer_type: form.customer_type,
        opening_balance: parseFloat(form.opening_balance) || 0,
      });
      if (err) throw err;
      setShowModal(false);
      setForm({
        name: "",
        phone: "",
        address: "",
        gstin: "",
        state_code: "32",
        customer_type: "B2C",
        opening_balance: "0",
      });
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save customer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customers</h1>
          <p className="text-xs text-slate-500">
            {customers.length} customers • Total Pending Dues:{" "}
            <strong className="text-amber-700">{formatINR(totalDue, true)}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#27247b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e1b63] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, or GSTIN..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#27247b]"
          />
        </div>
        <button
          type="button"
          onClick={() => setOnlyDue((v) => !v)}
          className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
            onlyDue
              ? "border-amber-400 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          Only Pending Dues
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-40 items-center justify-center text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading customers...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            No customers found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5 text-right">Billed</th>
                  <th className="px-4 py-2.5 text-right">Paid</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/customers/${c.id}`}
                        className="font-semibold text-[#27247b] hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.gstin && (
                        <div className="text-[11px] text-slate-500">{c.gstin}</div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {c.customer_type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{c.phone || "-"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">
                      {formatINR(c.total_billed)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                      {formatINR(c.total_paid)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                      <span
                        className={
                          c.balance > 0.01
                            ? "text-amber-700"
                            : c.balance < -0.01
                              ? "text-emerald-700"
                              : "text-slate-500"
                        }
                      >
                        {c.balance > 0.01
                          ? `${formatINR(c.balance, true)} Due`
                          : c.balance < -0.01
                            ? `${formatINR(Math.abs(c.balance), true)} Adv`
                            : "Settled"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Customer Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Add Customer</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {error && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Default Type
                  </label>
                  <select
                    value={form.customer_type}
                    onChange={(e) =>
                      setForm({ ...form, customer_type: e.target.value as InvoiceType })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="B2C">B2C</option>
                    <option value="B2B">B2B</option>
                    <option value="IGST">IGST</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Address
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    GSTIN
                  </label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) =>
                      setForm({ ...form, gstin: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    State
                  </label>
                  <select
                    value={form.state_code}
                    onChange={(e) =>
                      setForm({ ...form, state_code: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Opening Balance (₹ due before using this app)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form.opening_balance}
                  onChange={(e) =>
                    setForm({ ...form, opening_balance: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#27247b] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e1b63] disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
