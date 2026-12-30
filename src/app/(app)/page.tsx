import Link from "next/link";
import {
  FileText,
  IndianRupee,
  PlusCircle,
  Users,
  BarChart3,
  Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDateDDMMYYYY, formatINR, todayISO } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    { data: monthInvoices },
    { data: allInvoices },
    { data: allPayments },
    { data: customers },
    { data: recentInvoices },
  ] = await Promise.all([
    supabase
      .from("invoices")
      .select("invoice_type, invoice_date, grand_total")
      .gte("invoice_date", monthStart),
    supabase.from("invoices").select("grand_total"),
    supabase.from("payments").select("amount, payment_date, mode"),
    supabase.from("customers").select("opening_balance"),
    supabase
      .from("invoices")
      .select("id, invoice_no, invoice_date, invoice_type, customer_name, grand_total")
      .order("invoice_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const todaySales = (monthInvoices || [])
    .filter((i) => i.invoice_date === today)
    .reduce((s, i) => s + Number(i.grand_total || 0), 0);
  const todayBills = (monthInvoices || []).filter(
    (i) => i.invoice_date === today
  ).length;
  const monthSales = (monthInvoices || []).reduce(
    (s, i) => s + Number(i.grand_total || 0),
    0
  );
  const monthBills = (monthInvoices || []).length;

  const collectedToday = (allPayments || [])
    .filter((p) => p.payment_date === today)
    .reduce((s, p) => s + Number(p.amount || 0), 0);

  const totalOpening = (customers || []).reduce(
    (s, c) => s + Number(c.opening_balance || 0),
    0
  );
  const totalBilledAll = (allInvoices || []).reduce(
    (s, i) => s + Number(i.grand_total || 0),
    0
  );
  const totalPaidAll = (allPayments || []).reduce(
    (s, p) => s + Number(p.amount || 0),
    0
  );
  const totalReceivable = Math.max(0, totalOpening + totalBilledAll - totalPaidAll);

  const countsByType = { B2B: 0, B2C: 0, IGST: 0 };
  for (const inv of monthInvoices || []) {
    if (inv.invoice_type in countsByType) {
      countsByType[inv.invoice_type as keyof typeof countsByType] += 1;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-xs text-slate-500">
            Tee Tee Cee Pavings &amp; Hollow Bricks • Today: {formatDateDDMMYYYY(today)}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/invoices/new"
            className="inline-flex items-center gap-2 rounded-lg bg-[#27247b] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#1e1b63]"
          >
            <PlusCircle className="h-4 w-4" />
            New Invoice
          </Link>
          <Link
            href="/reports"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <BarChart3 className="h-4 w-4" />
            Sales Report
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Sales</span>
            <IndianRupee className="h-4 w-4 text-[#27247b]" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 tabular-nums md:text-2xl">
            {formatINR(todaySales, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {todayBills} bill{todayBills === 1 ? "" : "s"} today
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>This Month</span>
            <FileText className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 tabular-nums md:text-2xl">
            {formatINR(monthSales, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {monthBills} bills (B2B {countsByType.B2B} • B2C {countsByType.B2C} • IGST{" "}
            {countsByType.IGST})
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Collected Today</span>
            <Wallet className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-slate-900 tabular-nums md:text-2xl">
            {formatINR(collectedToday, true)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Cash / UPI / Bank</div>
        </div>

        <Link
          href="/customers"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm hover:bg-amber-100/70 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-amber-800">
            <span>Pending Dues</span>
            <Users className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 text-xl font-extrabold text-amber-900 tabular-nums md:text-2xl">
            {formatINR(totalReceivable, true)}
          </div>
          <div className="mt-1 text-xs text-amber-700">View balances →</div>
        </Link>
      </div>

      {/* Recent Invoices */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-900">Recent Invoices</h2>
          <Link
            href="/invoices"
            className="text-xs font-semibold text-[#27247b] hover:underline"
          >
            View all →
          </Link>
        </div>

        {!recentInvoices || recentInvoices.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No invoices yet. Click{" "}
            <Link
              href="/invoices/new"
              className="font-semibold text-[#27247b] hover:underline"
            >
              New Invoice
            </Link>{" "}
            to create your first bill.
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
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentInvoices.map((inv) => (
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
                    <td className="px-4 py-2.5 text-slate-800">
                      {inv.customer_name}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {formatINR(Number(inv.grand_total), true)}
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
