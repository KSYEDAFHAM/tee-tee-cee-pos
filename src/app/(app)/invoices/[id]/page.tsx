"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Pencil, Printer, Trash2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { BusinessSettings, InvoiceItem, InvoiceWithItems } from "@/lib/types";
import {
  InvoiceDocument,
  type PrintDocumentMode,
} from "@/components/InvoiceDocument";

export default function InvoiceViewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [invoice, setInvoice] = useState<InvoiceWithItems | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [mode, setMode] = useState<PrintDocumentMode>("tax_invoice");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        const [invRes, itemsRes, setRes, profRes] = await Promise.all([
          supabase.from("invoices").select("*").eq("id", params.id).single(),
          supabase
            .from("invoice_items")
            .select("*")
            .eq("invoice_id", params.id)
            .order("line_no"),
          supabase.from("business_settings").select("*").eq("id", 1).single(),
          user
            ? supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
            : Promise.resolve({ data: null }),
        ]);
        if (invRes.error) throw invRes.error;
        if (setRes.error) throw setRes.error;
        setInvoice({
          ...(invRes.data as Omit<InvoiceWithItems, "items">),
          items: (itemsRes.data as InvoiceItem[]) || [],
        });
        setSettings(setRes.data as BusinessSettings);
        setIsOwner(profRes.data?.role === "owner");
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Invoice not found.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [params.id]);

  const handlePrint = () => {
    window.print();
  };

  const handleDelete = async () => {
    if (!invoice || !window.confirm(`Delete invoice ${invoice.invoice_no}? This cannot be undone.`)) {
      return;
    }
    const supabase = createClient();
    const { error: err } = await supabase
      .from("invoices")
      .delete()
      .eq("id", invoice.id);
    if (err) {
      alert(err.message);
      return;
    }
    router.push("/invoices");
  };

  if (loading) {
    return (
      <div className="flex h-60 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading invoice...
      </div>
    );
  }

  if (error || !invoice || !settings) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || "Could not load invoice."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <Link
            href="/invoices"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Bills
          </Link>
          {invoice.customer_id && (
            <Link
              href={`/customers/${invoice.customer_id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Users className="h-3.5 w-3.5" />
              Customer Ledger
            </Link>
          )}
        </div>

        {/* Toggle between Tax Invoice and Delivery Slip (with/without prices) */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: "tax_invoice", label: "Tax Invoice" },
            { id: "delivery_slip_no_prices", label: "Delivery Slip (No Price)" },
            { id: "delivery_slip_with_prices", label: "Delivery Slip (With Price)" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id as PrintDocumentMode)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                mode === opt.id
                  ? "bg-white text-[#27247b] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/invoices/${invoice.id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Link>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#27247b] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e1b63] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100 cursor-pointer"
              title="Delete Invoice (Owner only)"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable wrapper on narrow phones, full A4 on print */}
      <div className="overflow-x-auto pb-4 print:overflow-visible print:pb-0">
        <div className="min-w-[680px] print:min-w-0">
          <InvoiceDocument invoice={invoice} settings={settings} mode={mode} />
        </div>
      </div>
    </div>
  );
}
