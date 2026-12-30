"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil, PlusCircle, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Invoice, InvoiceType } from "@/lib/types";
import { formatDateDDMMYYYY, formatINR } from "@/lib/format";

export default function InvoicesListPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | InvoiceType>("ALL");

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("invoices")
        .select("*")
        .order("invoice_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(300);
      setInvoices((data as Invoice[]) || []);
      setLoading(false);
    };
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (typeFilter !== "ALL" && inv.invoice_type !== typeFilter) return false;
      if (!q) return true;
      return (
        inv.invoice_no.toLowerCase().includes(q) ||
        inv.customer_name.toLowerCase().includes(q) ||
        (inv.vehicle_number || "").toLowerCase().includes(q)
      );
    });
  }, [invoices, search, typeFilter]);

  const totalSum = filtered.reduce((s, i) => s + Number(i.grand_total || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Invoices</h1>
          <p className="text-xs text-slate-500">
            {filtered.length} bill{filtered.length === 1 ? "" : "s"} • Total{" "}
            <strong className="text-slate-800">{formatINR(totalSum, true)}</strong>
          </p>
        </div>
        <Link
          href="/invoices/new"
          className="inline-flex items-center gap-2 rounded-lg bg-[#27247b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e1b63]"
        >
          <PlusCircle className="h-4 w-4" />
          New Invoice
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice no, customer, or vehicle no..."
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#27247b]"
          />
        </div>
        <div className="flex rounded-lg border border-slate-200 p-0.5">
          {(["ALL", "B2B", "B2C", "IGST"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                typeFilter === t
                  ? "bg-[#27247b] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex h-40 items-center justify-center text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading invoices...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching invoices found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Invoice No</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Vehicle</th>
                  <th className="px-4 py-2.5 text-right">Taxable</th>
                  <th className="px-4 py-2.5 text-right">GST</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="w-10 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-[#27247b]">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="hover:underline"
                      >
                        {inv.invoice_no}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {formatDateDDMMYYYY(inv.invoice_date)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {inv.invoice_type}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {inv.customer_name}
                    </td>
                    <td className="px-4 py-2.5 text-xs uppercase text-slate-500">
                      {inv.vehicle_number || "-"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {formatINR(Number(inv.taxable_total))}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                      {formatINR(Number(inv.gst_total))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900">
                      {formatINR(Number(inv.grand_total), true)}
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <Link
                        href={`/invoices/${inv.id}/edit`}
                        className="inline-flex rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#27247b]"
                        title="Edit invoice"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Link>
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
}
