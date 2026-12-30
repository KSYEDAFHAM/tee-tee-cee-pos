"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import * as XLSX from "xlsx";
import { createClient } from "@/lib/supabase/client";
import type {
  BusinessSettings,
  InvoiceItem,
  InvoiceType,
  InvoiceWithItems,
} from "@/lib/types";
import {
  formatDateDDMMYYYY,
  formatINR,
  formatQty,
  getFinancialYear,
  todayISO,
} from "@/lib/format";

function getMonthBounds(dateISO: string) {
  const [y, m] = dateISO.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { start, end };
}

type ReportViewMode = "by_bill" | "by_item";

export default function ReportsPage() {
  const today = todayISO();
  const initial = getMonthBounds(today);

  const [fromDate, setFromDate] = useState(initial.start);
  const [toDate, setToDate] = useState(initial.end);
  const [typeFilter, setTypeFilter] = useState<"ALL" | InvoiceType>("ALL");
  const [viewMode, setViewMode] = useState<ReportViewMode>("by_bill");
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [invoices, setInvoices] = useState<InvoiceWithItems[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReport = async () => {
    setLoading(true);
    const supabase = createClient();
    const [setRes, invRes] = await Promise.all([
      supabase.from("business_settings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("invoices")
        .select("*")
        .gte("invoice_date", fromDate)
        .lte("invoice_date", toDate)
        .order("invoice_date")
        .order("sequence_number"),
    ]);

    const invList = (invRes.data as Omit<InvoiceWithItems, "items">[]) || [];
    const itemsByInv = new Map<string, InvoiceItem[]>();
    if (invList.length > 0) {
      const { data: itemsData } = await supabase
        .from("invoice_items")
        .select("*")
        .in(
          "invoice_id",
          invList.map((i) => i.id)
        )
        .order("line_no");

      for (const it of (itemsData as InvoiceItem[]) || []) {
        const arr = itemsByInv.get(it.invoice_id) || [];
        arr.push(it);
        itemsByInv.set(it.invoice_id, arr);
      }
    }

    setSettings((setRes.data as BusinessSettings) || null);
    setInvoices(
      invList.map((inv) => ({ ...inv, items: itemsByInv.get(inv.id) || [] }))
    );
    setLoading(false);
  };

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate]);

  const filtered = useMemo(() => {
    if (typeFilter === "ALL") return invoices;
    return invoices.filter((inv) => inv.invoice_type === typeFilter);
  }, [invoices, typeFilter]);

  const flatRows = useMemo(() => {
    const out: {
      billSlNo: number;
      invoiceId: string;
      date: string;
      invoiceNo: string;
      customerName: string;
      gstNo: string;
      hsnCode: string;
      itemName: string;
      qty: number;
      rate: number;
      amount: number;
      gst: number;
      total: number;
      isFirst: boolean;
    }[] = [];
    filtered.forEach((inv, bIdx) => {
      inv.items.forEach((it, idx) => {
        out.push({
          billSlNo: bIdx + 1,
          invoiceId: inv.id,
          date: formatDateDDMMYYYY(inv.invoice_date),
          invoiceNo: inv.invoice_no,
          customerName: inv.customer_name,
          gstNo: inv.customer_gstin || "-",
          hsnCode: it.hsn_code || "",
          itemName: it.item_name,
          qty: Number(it.qty || 0),
          rate: Number(it.rate || 0),
          amount: Number(it.taxable_amount || 0),
          gst: Number(it.gst_amount || 0),
          total: Number(it.line_total || 0),
          isFirst: idx === 0,
        });
      });
    });
    return out;
  }, [filtered]);

  const totals = useMemo(() => {
    let qty = 0;
    let amount = 0;
    let gst = 0;
    let total = 0;
    for (const inv of filtered) {
      for (const it of inv.items) {
        qty += Number(it.qty || 0);
      }
      amount += Number(inv.taxable_total || 0);
      gst += Number(inv.gst_total || 0);
      total += Number(inv.grand_total || 0);
    }
    return { qty, amount, gst, total };
  }, [filtered]);

  const applyPreset = (preset: "this_month" | "last_month" | "this_fy") => {
    const now = new Date();
    if (preset === "this_month") {
      const b = getMonthBounds(todayISO());
      setFromDate(b.start);
      setToDate(b.end);
    } else if (preset === "last_month") {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15);
      const iso = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-15`;
      const b = getMonthBounds(iso);
      setFromDate(b.start);
      setToDate(b.end);
    } else {
      const fy = getFinancialYear(todayISO());
      const startYr = 2000 + Number(fy.split("-")[0]);
      setFromDate(`${startYr}-04-01`);
      setToDate(`${startYr + 1}-03-31`);
    }
  };

  const buildGroupedExportRows = () => {
    const rows: Record<string, string | number>[] = [];
    filtered.forEach((inv, idx) => {
      const hsnList = Array.from(
        new Set(inv.items.map((it) => it.hsn_code).filter(Boolean))
      ).join(", ");
      const itemList = inv.items
        .map((it) => `${it.item_name} (${formatQty(Number(it.qty))})`)
        .join(", ");
      const qtySum = inv.items.reduce((s, it) => s + Number(it.qty || 0), 0);
      const avgRate =
        inv.items.length === 1 ? Number(inv.items[0].rate || 0) : "";
      rows.push({
        "Sl No": idx + 1,
        Date: formatDateDDMMYYYY(inv.invoice_date),
        "Invoice No": inv.invoice_no,
        "Customer Name": inv.customer_name,
        "Gst No": inv.customer_gstin || "",
        "HSN Code": hsnList,
        "Item Name": itemList,
        Quantity: qtySum,
        Rate: avgRate,
        Amount: Number(inv.taxable_total || 0),
        GST: Number(inv.gst_total || 0),
        Total: Number(inv.grand_total || 0),
      });
    });
    return rows;
  };

  const buildFlatExportRows = () =>
    flatRows.map((r) => ({
      "Sl No": r.billSlNo,
      Date: r.date,
      "Invoice No": r.invoiceNo,
      "Customer Name": r.customerName,
      "Gst No": r.gstNo === "-" ? "" : r.gstNo,
      "HSN Code": r.hsnCode,
      "Item Name": r.itemName,
      Quantity: r.qty,
      Rate: r.rate,
      Amount: r.amount,
      GST: r.gst,
      Total: r.total,
    }));

  const exportExcel = () => {
    const billRows = buildGroupedExportRows();
    billRows.push({
      "Sl No": "",
      Date: "",
      "Invoice No": "",
      "Customer Name": "Grand Total",
      "Gst No": "",
      "HSN Code": "",
      "Item Name": "",
      Quantity: totals.qty,
      Rate: "",
      Amount: Number(totals.amount.toFixed(2)),
      GST: Number(totals.gst.toFixed(2)),
      Total: Number(totals.total.toFixed(2)),
    });

    const itemRows = buildFlatExportRows();
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(billRows);
    const colWidths = [
      { wch: 7 },
      { wch: 12 },
      { wch: 15 },
      { wch: 24 },
      { wch: 18 },
      { wch: 12 },
      { wch: 30 },
      { wch: 10 },
      { wch: 10 },
      { wch: 13 },
      { wch: 12 },
      { wch: 13 },
    ];
    ws1["!cols"] = colWidths;
    const ws2 = XLSX.utils.json_to_sheet(itemRows);
    ws2["!cols"] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws1, "By Bill");
    XLSX.utils.book_append_sheet(wb, ws2, "By Item");
    XLSX.writeFile(
      wb,
      `TTC_Sales_Report_${formatDateDDMMYYYY(fromDate)}_to_${formatDateDDMMYYYY(toDate)}.xlsx`
    );
  };

  const exportCSV = () => {
    const rows =
      viewMode === "by_bill" ? buildGroupedExportRows() : buildFlatExportRows();
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `TTC_Sales_Report_${formatDateDDMMYYYY(fromDate)}_to_${formatDateDDMMYYYY(toDate)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar (hidden when printing) */}
      <div className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Detailed Sales Report
            </h1>
            <p className="text-xs text-slate-500">
              Filter by date or bill type • View grouped by bill or item-wise • Export Excel (.xlsx), CSV, or PDF
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportExcel}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={exportCSV}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#27247b] px-3 py-2 text-xs font-bold text-white hover:bg-[#1e1b63] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print / PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              From
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#27247b]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              To
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-[#27247b]"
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

          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("by_bill")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "by_bill"
                  ? "bg-white text-[#27247b] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              By Bill
            </button>
            <button
              type="button"
              onClick={() => setViewMode("by_item")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "by_item"
                  ? "bg-white text-[#27247b] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              By Item
            </button>
          </div>

          <div className="ml-auto flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset("this_month")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset("last_month")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Last Month
            </button>
            <button
              type="button"
              onClick={() => applyPreset("this_fy")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              This FY
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="text-[11px] font-medium uppercase text-slate-500">
              Invoices / Items
            </div>
            <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
              {filtered.length}{" "}
              <span className="text-xs font-semibold text-slate-400">
                ({flatRows.length} items)
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="text-[11px] font-medium uppercase text-slate-500">
              Taxable Amount
            </div>
            <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
              {formatINR(totals.amount, true)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <div className="text-[11px] font-medium uppercase text-slate-500">
              Total GST
            </div>
            <div className="mt-1 text-lg font-extrabold text-slate-900 tabular-nums">
              {formatINR(totals.gst, true)}
            </div>
          </div>
          <div className="rounded-xl border border-[#27247b]/20 bg-[#27247b]/5 px-4 py-3 shadow-sm">
            <div className="text-[11px] font-semibold uppercase text-[#27247b]">
              Grand Total
            </div>
            <div className="mt-1 text-lg font-extrabold text-[#27247b] tabular-nums">
              {formatINR(totals.total, true)}
            </div>
          </div>
        </div>
      </div>

      {/* Printable Landscape Report Sheet */}
      <div className="report-print-sheet rounded-xl border border-slate-200 bg-white p-5 shadow-sm print:border-none print:p-0 print:shadow-none">
        <div className="mb-4 text-center">
          <div className="text-right text-xs font-semibold text-slate-600">
            Mob : {settings?.phone || "+91 95399 27927"}
          </div>
          <h2
            className="text-2xl font-extrabold tracking-tight"
            style={{ color: "#d9251d" }}
          >
            {settings?.business_name || "Tee Tee Cee"}
          </h2>
          <p
            className="text-sm font-bold uppercase tracking-wide"
            style={{ color: "#6b7c32" }}
          >
            {settings?.business_tagline || "PAVINGS & HOLLOW BRICKS"}
          </p>
          <p className="text-xs uppercase text-indigo-900">
            {settings?.address ||
              "534 A, B, MOOCHIKKAL, POOKOTTUMPADAM, AMARAMBALAM, MALAPPURAM - 679332"}
          </p>
          <p className="text-xs font-bold text-slate-900">
            GSTIN: {settings?.gstin || "32DKCPK6649L1ZU"}
          </p>
          <h3 className="mt-2 text-sm font-extrabold uppercase underline">
            DETAILED SALES REPORT FROM {formatDateDDMMYYYY(fromDate)} TO{" "}
            {formatDateDDMMYYYY(toDate)}
            {typeFilter !== "ALL" ? ` (${typeFilter})` : ""}
          </h3>
        </div>

        {loading ? (
          <div className="flex h-36 items-center justify-center text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading report...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No invoices found between {formatDateDDMMYYYY(fromDate)} and{" "}
            {formatDateDDMMYYYY(toDate)}.
          </div>
        ) : (
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-[11px] print:text-[9.5px]">
              <thead>
                <tr className="border-y-2 border-black bg-slate-50 text-black print:bg-transparent">
                  <th className="border-x border-black/30 px-1.5 py-2 text-center font-bold whitespace-nowrap">
                    Sl No
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-left font-bold whitespace-nowrap">
                    Date
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-left font-bold whitespace-nowrap">
                    Invoice No
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-left font-bold">
                    Customer Name
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-left font-bold whitespace-nowrap">
                    Gst No
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-center font-bold whitespace-nowrap">
                    HSN Code
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-left font-bold">
                    Item Name
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-right font-bold whitespace-nowrap">
                    Quantity
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-right font-bold whitespace-nowrap">
                    Rate
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-right font-bold whitespace-nowrap">
                    Amount
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-right font-bold whitespace-nowrap">
                    GST
                  </th>
                  <th className="border-r border-black/30 px-1.5 py-2 text-right font-bold whitespace-nowrap">
                    Total
                  </th>
                </tr>
              </thead>

              {viewMode === "by_bill" ? (
                <tbody>
                  {filtered.map((inv, idx) => {
                    const isMulti = inv.items.length > 1;
                    const rowSpan = inv.items.length + (isMulti ? 1 : 0);
                    const billQty = inv.items.reduce(
                      (s, it) => s + Number(it.qty || 0),
                      0
                    );
                    return (
                      <React.Fragment key={inv.id}>
                        {inv.items.map((it, itemIdx) => (
                          <tr
                            key={it.id}
                            className={`align-top ${
                              itemIdx === 0
                                ? "border-t border-black/60"
                                : "border-t border-black/15"
                            } ${
                              !isMulti && itemIdx === inv.items.length - 1
                                ? "border-b border-black/60"
                                : ""
                            }`}
                          >
                            {itemIdx === 0 && (
                              <>
                                <td
                                  rowSpan={rowSpan}
                                  className="border-x border-b border-black/30 px-1.5 py-1.5 text-center font-semibold tabular-nums align-top"
                                >
                                  {idx + 1}
                                </td>
                                <td
                                  rowSpan={rowSpan}
                                  className="border-r border-b border-black/30 px-1.5 py-1.5 whitespace-nowrap align-top"
                                >
                                  {formatDateDDMMYYYY(inv.invoice_date)}
                                </td>
                                <td
                                  rowSpan={rowSpan}
                                  className="border-r border-b border-black/30 px-1.5 py-1.5 font-semibold whitespace-nowrap align-top"
                                >
                                  <Link
                                    href={`/invoices/${inv.id}`}
                                    className="text-[#27247b] hover:underline print:text-black print:no-underline"
                                  >
                                    {inv.invoice_no}
                                  </Link>
                                </td>
                                <td
                                  rowSpan={rowSpan}
                                  className="border-r border-b border-black/30 px-1.5 py-1.5 font-medium uppercase align-top"
                                >
                                  {inv.customer_name}
                                </td>
                                <td
                                  rowSpan={rowSpan}
                                  className="border-r border-b border-black/30 px-1.5 py-1.5 whitespace-nowrap uppercase text-slate-700 align-top print:text-black"
                                >
                                  {inv.customer_gstin || "-"}
                                </td>
                              </>
                            )}
                            <td className="border-r border-black/25 px-1.5 py-1.5 text-center whitespace-nowrap">
                              {it.hsn_code || ""}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1.5 uppercase">
                              {it.item_name}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                              {formatQty(Number(it.qty))}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                              {formatINR(Number(it.rate))}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                              {formatINR(Number(it.taxable_amount))}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                              {formatINR(Number(it.gst_amount))}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1.5 text-right font-semibold tabular-nums whitespace-nowrap">
                              {formatINR(
                                isMulti
                                  ? Number(it.line_total)
                                  : Number(inv.grand_total)
                              )}
                            </td>
                          </tr>
                        ))}

                        {isMulti && (
                          <tr className="border-t border-b border-black/60 bg-slate-50/80 text-[10.5px] font-bold print:bg-transparent">
                            <td
                              colSpan={2}
                              className="border-r border-black/25 px-1.5 py-1 text-right uppercase text-slate-700 print:text-black"
                            >
                              Bill Total
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                              {formatQty(billQty)}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1" />
                            <td className="border-r border-black/25 px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                              {formatINR(Number(inv.taxable_total))}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                              {formatINR(Number(inv.gst_total))}
                            </td>
                            <td className="border-r border-black/25 px-1.5 py-1 text-right tabular-nums whitespace-nowrap">
                              {formatINR(Number(inv.grand_total))}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                  <tr className="border-y-2 border-black bg-slate-100 font-extrabold text-black print:bg-transparent">
                    <td
                      colSpan={7}
                      className="border-x border-black/30 px-2 py-2 text-right uppercase"
                    >
                      Grand Total
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatQty(totals.qty)}
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2" />
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatINR(totals.amount)}
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatINR(totals.gst)}
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatINR(totals.total)}
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody>
                  {flatRows.map((r, i) => (
                    <tr
                      key={`${r.invoiceId}-${i}`}
                      className={`border-b border-black/25 hover:bg-slate-50/70 print:hover:bg-transparent ${
                        r.isFirst ? "border-t border-black/40" : ""
                      }`}
                    >
                      <td className="border-x border-black/25 px-1.5 py-1.5 text-center tabular-nums">
                        {i + 1}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 whitespace-nowrap">
                        {r.date}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 font-semibold whitespace-nowrap">
                        <Link
                          href={`/invoices/${r.invoiceId}`}
                          className="text-[#27247b] hover:underline print:text-black print:no-underline"
                        >
                          {r.invoiceNo}
                        </Link>
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 font-medium uppercase">
                        {r.customerName}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 whitespace-nowrap uppercase text-slate-700 print:text-black">
                        {r.gstNo}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 text-center whitespace-nowrap">
                        {r.hsnCode}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 uppercase">
                        {r.itemName}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                        {formatQty(r.qty)}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                        {formatINR(r.rate)}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                        {formatINR(r.amount)}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap">
                        {formatINR(r.gst)}
                      </td>
                      <td className="border-r border-black/25 px-1.5 py-1.5 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatINR(r.total)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-y-2 border-black bg-slate-100 font-extrabold text-black print:bg-transparent">
                    <td
                      colSpan={7}
                      className="border-x border-black/30 px-2 py-2 text-right uppercase"
                    >
                      Grand Total
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatQty(totals.qty)}
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2" />
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatINR(totals.amount)}
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatINR(totals.gst)}
                    </td>
                    <td className="border-r border-black/30 px-1.5 py-2 text-right tabular-nums whitespace-nowrap">
                      {formatINR(totals.total)}
                    </td>
                  </tr>
                </tbody>
              )}
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
