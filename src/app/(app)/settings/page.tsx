"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  BusinessSettings,
  InvoiceCounter,
  InvoiceType,
  Profile,
} from "@/lib/types";
import { getFinancialYear, todayISO } from "@/lib/format";

export default function SettingsPage() {
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [counters, setCounters] = useState<InvoiceCounter[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [myRole, setMyRole] = useState<string>("staff");
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingCounters, setSavingCounters] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentFY = getFinancialYear(todayISO());
  const [selectedFY, setSelectedFY] = useState(currentFY);
  const [counterDraft, setCounterDraft] = useState<Record<InvoiceType, string>>({
    B2B: "1",
    B2C: "1",
    IGST: "1",
  });

  const load = async () => {
    setLoading(true);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const [setRes, cntRes, profRes] = await Promise.all([
      supabase.from("business_settings").select("*").eq("id", 1).single(),
      supabase.from("invoice_counters").select("*").order("financial_year", { ascending: false }),
      supabase.from("profiles").select("*").order("created_at"),
    ]);

    setSettings((setRes.data as BusinessSettings) || null);
    const cntList = (cntRes.data as InvoiceCounter[]) || [];
    setCounters(cntList);
    const profList = (profRes.data as Profile[]) || [];
    setProfiles(profList);
    const me = profList.find((p) => p.id === user?.id);
    setMyRole(me?.role || "staff");
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const getVal = (t: InvoiceType) =>
      String(
        counters.find((c) => c.invoice_type === t && c.financial_year === selectedFY)
          ?.next_number ?? 1
      );
    setCounterDraft({
      B2B: getVal("B2B"),
      B2C: getVal("B2C"),
      IGST: getVal("IGST"),
    });
  }, [counters, selectedFY]);

  const isOwner = myRole === "owner";

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setNotice(null);
    setError(null);
    try {
      const supabase = createClient();
      const { error: err } = await supabase
        .from("business_settings")
        .update({
          business_name: settings.business_name.trim(),
          business_tagline: settings.business_tagline.trim(),
          address: settings.address.trim(),
          phone: settings.phone.trim(),
          gstin: settings.gstin.trim().toUpperCase(),
          state_name: settings.state_name.trim(),
          state_code: settings.state_code.trim(),
          bank_name: settings.bank_name.trim(),
          bank_account_no: settings.bank_account_no.trim(),
          bank_ifsc: settings.bank_ifsc.trim().toUpperCase(),
          terms_and_conditions: settings.terms_and_conditions,
          default_hsn: settings.default_hsn.trim(),
          default_tax_rate: Number(settings.default_tax_rate) || 18,
          signatory_label: settings.signatory_label.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      if (err) throw err;
      setNotice("Business settings saved!");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCounters = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCounters(true);
    setNotice(null);
    setError(null);
    try {
      const supabase = createClient();
      const rows = (["B2B", "B2C", "IGST"] as InvoiceType[]).map((t) => ({
        invoice_type: t,
        financial_year: selectedFY,
        next_number: Math.max(1, parseInt(counterDraft[t], 10) || 1),
        updated_at: new Date().toISOString(),
      }));
      const { error: err } = await supabase
        .from("invoice_counters")
        .upsert(rows, { onConflict: "invoice_type,financial_year" });
      if (err) throw err;
      setNotice(`Invoice counters updated for FY ${selectedFY}!`);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not update counters.");
    } finally {
      setSavingCounters(false);
    }
  };

  const handleToggleRole = async (prof: Profile) => {
    const newRole = prof.role === "owner" ? "staff" : "owner";
    const supabase = createClient();
    const { error: err } = await supabase
      .from("profiles")
      .update({ role: newRole })
      .eq("id", prof.id);
    if (err) {
      alert(err.message);
      return;
    }
    await load();
  };

  if (loading || !settings) {
    return (
      <div className="flex h-60 items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Settings</h1>
        <p className="text-xs text-slate-500">
          Business header, bank details, starting invoice numbers per Financial Year, and users.
          {!isOwner && (
            <span className="ml-2 font-semibold text-amber-700">
              (Read-only — Owner access required to edit)
            </span>
          )}
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Invoice Numbering Series */}
      <form
        onSubmit={handleSaveCounters}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Invoice Numbering Counters (B2B / B2C / IGST)
            </h2>
            <p className="text-xs text-slate-500">
              Format: <code>TYPE/NUMBER/FY</code> (resets automatically every April 1)
            </p>
          </div>
          <input
            type="text"
            value={selectedFY}
            onChange={(e) => setSelectedFY(e.target.value.trim())}
            className="w-28 rounded-lg border border-slate-300 px-3 py-1.5 text-center text-sm font-semibold"
            placeholder="26-27"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(["B2B", "B2C", "IGST"] as InvoiceType[]).map((t) => (
            <div key={t} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Next {t} Number
              </label>
              <input
                type="number"
                min="1"
                disabled={!isOwner}
                value={counterDraft[t]}
                onChange={(e) =>
                  setCounterDraft({ ...counterDraft, [t]: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums disabled:opacity-60"
              />
              <div className="mt-1 text-[11px] text-slate-500">
                Preview: <strong>{t}/{counterDraft[t] || 1}/{selectedFY}</strong>
              </div>
            </div>
          ))}
        </div>

        {isOwner && (
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={savingCounters}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#27247b] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e1b63] disabled:opacity-50 cursor-pointer"
            >
              {savingCounters ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Counters
            </button>
          </div>
        )}
      </form>

      {/* Business Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="mb-3 text-sm font-bold text-slate-900">
          Business &amp; Bank Details
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Business Name
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.business_name}
              onChange={(e) =>
                setSettings({ ...settings, business_name: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Tagline
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.business_tagline}
              onChange={(e) =>
                setSettings({ ...settings, business_tagline: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Phone
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.phone}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Address
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.address}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              GSTIN
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.gstin}
              onChange={(e) => setSettings({ ...settings, gstin: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Bank Name
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.bank_name}
              onChange={(e) =>
                setSettings({ ...settings, bank_name: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Bank A/C No
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.bank_account_no}
              onChange={(e) =>
                setSettings({ ...settings, bank_account_no: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Bank IFSC
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.bank_ifsc}
              onChange={(e) =>
                setSettings({ ...settings, bank_ifsc: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Default HSN
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.default_hsn}
              onChange={(e) =>
                setSettings({ ...settings, default_hsn: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Default GST %
            </label>
            <input
              type="number"
              step="0.01"
              disabled={!isOwner}
              value={settings.default_tax_rate}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  default_tax_rate: parseFloat(e.target.value) || 0,
                })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Signatory Label
            </label>
            <input
              type="text"
              disabled={!isOwner}
              value={settings.signatory_label}
              onChange={(e) =>
                setSettings({ ...settings, signatory_label: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Terms &amp; Conditions (printed at bottom-left of Tax Invoice)
            </label>
            <textarea
              rows={3}
              disabled={!isOwner}
              value={settings.terms_and_conditions}
              onChange={(e) =>
                setSettings({ ...settings, terms_and_conditions: e.target.value })
              }
              placeholder="Optional..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
        </div>

        {isOwner && (
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#27247b] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e1b63] disabled:opacity-50 cursor-pointer"
            >
              {savingSettings ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Business Settings
            </button>
          </div>
        )}
      </form>

      {/* Users / Roles */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#27247b]" />
          <h2 className="text-sm font-bold text-slate-900">
            Users (Owner &amp; Staff)
          </h2>
        </div>
        <p className="mb-3 text-xs text-slate-500">
          The first account created automatically becomes <strong>Owner</strong>. New accounts added via Login or Supabase Auth start as <strong>Staff</strong>.
        </p>
        <div className="divide-y divide-slate-100 text-sm">
          {profiles.map((p) => (
            <div key={p.id} className="flex items-center justify-between py-2.5">
              <div>
                <div className="font-semibold text-slate-900">
                  {p.full_name || p.email}
                </div>
                <div className="text-xs text-slate-500">{p.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                    p.role === "owner"
                      ? "bg-[#27247b]/10 text-[#27247b]"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {p.role}
                </span>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => handleToggleRole(p)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    Switch Role
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
