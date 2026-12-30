"use client";

import type { BusinessSettings, InvoiceWithItems } from "@/lib/types";
import {
  amountInWordsINR,
  formatDateDDMMYYYY,
  formatINR,
  formatQty,
} from "@/lib/format";

export type PrintDocumentMode =
  | "tax_invoice"
  | "delivery_slip_no_prices"
  | "delivery_slip_with_prices";

interface InvoiceDocumentProps {
  invoice: InvoiceWithItems;
  settings: BusinessSettings;
  mode?: PrintDocumentMode;
}

export function InvoiceDocument({
  invoice,
  settings,
  mode = "tax_invoice",
}: InvoiceDocumentProps) {
  const isDeliverySlip = mode !== "tax_invoice";
  const showPrices = mode !== "delivery_slip_no_prices";
  const totalQty = invoice.items.reduce((s, it) => s + Number(it.qty || 0), 0);

  // Fill blank rows so the A4 bordered invoice looks balanced just like KALA CANE.pdf
  const minRows = 8;
  const fillerCount = Math.max(0, minRows - invoice.items.length);

  const docTitle =
    mode === "tax_invoice" ? "Tax Invoice" : "Delivery Slip / Challan";

  return (
    <div
      id="invoice-print-sheet"
      className="mx-auto w-full max-w-[794px] bg-white text-black print:max-w-none"
      style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
    >
      <div className="border-[1.5px] border-black">
        {/* Header with TTC Logo + Company Details */}
        <div className="flex items-center gap-3 border-b-[1.5px] border-black px-3 py-2.5">
          <div className="h-[88px] w-[92px] shrink-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt={settings.business_name}
              className="h-full w-full object-contain"
            />
          </div>
          <div className="flex-1 text-center leading-tight pr-4">
            <h1
              className="text-[30px] font-extrabold tracking-tight"
              style={{
                color: "#d9251d",
                fontFamily: 'Arial, Helvetica, sans-serif',
              }}
            >
              {settings.business_name}
            </h1>
            <p
              className="mt-0.5 text-[14px] font-bold tracking-wide uppercase"
              style={{
                color: "#6b7c32",
                fontFamily: 'Arial, Helvetica, sans-serif',
              }}
            >
              {settings.business_tagline}
            </p>
            <p className="mt-1 text-[11.5px] uppercase">{settings.address}</p>
            <p className="text-[11.5px]">Contact No : {settings.phone}</p>
            <p className="text-[11.5px] font-semibold">
              GSTIN : {settings.gstin}
            </p>
          </div>
        </div>

        {/* Document Type Title */}
        <div className="border-b-[1.5px] border-black py-1 text-center text-[13px] font-bold">
          {docTitle}
        </div>

        {/* Invoice Meta Grid */}
        <div className="border-b border-black text-[12px]">
          <div className="grid grid-cols-12 border-b border-black">
            <div className="col-span-6 px-2 py-0.5 font-semibold">
              {isDeliverySlip ? "Challan / Inv No" : "Invoice No"} :{" "}
              <span className="font-bold">{invoice.invoice_no}</span>
            </div>
            <div className="col-span-6 border-l border-black px-2 py-0.5">
              Type : <span className="font-semibold">{invoice.invoice_type}</span>
              {"  "}|{"  "}FY : {invoice.financial_year}
            </div>
          </div>
          <div className="grid grid-cols-12 border-b border-black">
            <div className="col-span-6 px-2 py-0.5">
              {isDeliverySlip ? "Dispatch Date" : "Invoice Date"} :{" "}
              <span className="font-semibold">
                {formatDateDDMMYYYY(invoice.invoice_date)}
              </span>
            </div>
            <div className="col-span-6 border-l border-black px-2 py-0.5">
              Vehicle Number :{" "}
              <span className="font-semibold uppercase">
                {invoice.vehicle_number || ""}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-12">
            <div className="col-span-4 px-2 py-0.5">
              State : <span className="font-semibold">{invoice.state_name}</span>
            </div>
            <div className="col-span-2 border-l border-black px-2 py-0.5">
              Code : <span className="font-semibold">{invoice.state_code}</span>
            </div>
            <div className="col-span-6 border-l border-black px-2 py-0.5">
              Delivery Address :{" "}
              <span className="font-semibold">
                {invoice.delivery_address || ""}
              </span>
            </div>
          </div>
        </div>

        {/* Billing Address */}
        <div className="border-b-[1.5px] border-black text-[12px]">
          <div className="border-b border-black px-2 py-0.5 font-bold">
            {isDeliverySlip ? "Customer / Site Details" : "Billing Address"}
          </div>
          <div className="border-b border-black px-2 py-0.5">
            Name : <span className="font-semibold uppercase">{invoice.customer_name}</span>
          </div>
          <div className="border-b border-black px-2 py-0.5">
            Address :{" "}
            <span className="uppercase">{invoice.customer_address || "-"}</span>
            {invoice.customer_phone ? `  (Ph: ${invoice.customer_phone})` : ""}
          </div>
          <div className="px-2 py-0.5">
            GSTIN :{" "}
            <span className="font-semibold uppercase">
              {invoice.customer_gstin || "-"}
            </span>
          </div>
        </div>

        {/* Line Items Table (Single GST Column — NO CGST/SGST split) */}
        <table className="w-full border-collapse text-[11.5px]">
          <thead>
            <tr className="border-b border-black font-bold">
              <th className="w-[34px] border-r border-black px-1 py-1.5 text-center">
                No
              </th>
              <th className="w-[96px] border-r border-black px-1.5 py-1.5 text-left">
                Category
              </th>
              <th className="border-r border-black px-1.5 py-1.5 text-left">
                Item
              </th>
              <th className="w-[56px] border-r border-black px-1 py-1.5 text-center">
                HSN Code
              </th>
              <th className="w-[58px] border-r border-black px-1 py-1.5 text-center">
                Qty
              </th>
              {showPrices && (
                <>
                  <th className="w-[66px] border-r border-black px-1 py-1.5 text-right">
                    Rate
                  </th>
                  <th className="w-[82px] border-r border-black px-1 py-1.5 text-right">
                    Taxable
                  </th>
                  <th className="w-[44px] border-r border-black px-1 py-1.5 text-center">
                    Tax %
                  </th>
                  <th className="w-[80px] border-r border-black px-1 py-1.5 text-right">
                    GST
                  </th>
                  <th className="w-[84px] px-1.5 py-1.5 text-right">Total</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, idx) => (
              <tr key={item.id || idx} className="align-top">
                <td className="border-r border-black px-1 py-1.5 text-center">
                  {idx + 1}
                </td>
                <td className="border-r border-black px-1.5 py-1.5 uppercase">
                  {item.category}
                </td>
                <td className="border-r border-black px-1.5 py-1.5 uppercase font-medium">
                  {item.item_name}
                </td>
                <td className="border-r border-black px-1 py-1.5 text-center">
                  {item.hsn_code}
                </td>
                <td className="border-r border-black px-1 py-1.5 text-center">
                  {formatQty(item.qty)}
                </td>
                {showPrices && (
                  <>
                    <td className="border-r border-black px-1 py-1.5 text-right tabular-nums">
                      {formatINR(item.rate)}
                    </td>
                    <td className="border-r border-black px-1 py-1.5 text-right tabular-nums">
                      {formatINR(item.taxable_amount)}
                    </td>
                    <td className="border-r border-black px-1 py-1.5 text-center tabular-nums">
                      {Number(item.tax_rate)}
                    </td>
                    <td className="border-r border-black px-1 py-1.5 text-right tabular-nums">
                      {formatINR(item.gst_amount)}
                    </td>
                    <td className="px-1.5 py-1.5 text-right font-semibold tabular-nums">
                      {formatINR(item.line_total)}
                    </td>
                  </>
                )}
              </tr>
            ))}

            {Array.from({ length: fillerCount }).map((_, idx) => (
              <tr key={`filler-${idx}`} className="h-[26px]">
                <td className="border-r border-black" />
                <td className="border-r border-black" />
                <td className="border-r border-black" />
                <td className="border-r border-black" />
                <td className="border-r border-black" />
                {showPrices && (
                  <>
                    <td className="border-r border-black" />
                    <td className="border-r border-black" />
                    <td className="border-r border-black" />
                    <td className="border-r border-black" />
                    <td />
                  </>
                )}
              </tr>
            ))}

            {/* Totals Row */}
            <tr className="border-t border-b-[1.5px] border-black font-bold">
              <td
                colSpan={4}
                className="border-r border-black px-2 py-1 text-right"
              >
                Total
              </td>
              <td className="border-r border-black px-1 py-1 text-center tabular-nums">
                {formatQty(totalQty)}
              </td>
              {showPrices && (
                <>
                  <td className="border-r border-black" />
                  <td className="border-r border-black px-1 py-1 text-right tabular-nums">
                    {formatINR(invoice.taxable_total)}
                  </td>
                  <td className="border-r border-black" />
                  <td className="border-r border-black px-1 py-1 text-right tabular-nums">
                    {formatINR(invoice.gst_total)}
                  </td>
                  <td className="px-1.5 py-1 text-right tabular-nums">
                    {formatINR(invoice.subtotal)}
                  </td>
                </>
              )}
            </tr>
          </tbody>
        </table>

        {/* Footer Section */}
        {showPrices ? (
          <div className="grid grid-cols-12 text-[11.5px]">
            {/* Left column: Amount in Words, Bank Details, Terms */}
            <div className="col-span-5 flex flex-col border-r border-black">
              <div className="border-b border-black px-2 py-1.5">
                <div className="font-bold">Total Invoice amount in words :</div>
                <div className="mt-0.5 leading-snug">
                  {amountInWordsINR(invoice.grand_total)}
                </div>
              </div>
              <div className="border-b border-black px-2 py-1 text-center font-bold">
                Bank Details
              </div>
              <div className="grid grid-cols-12 border-b border-black">
                <div className="col-span-5 border-r border-black px-1.5 py-1 font-semibold">
                  Bank Name :
                </div>
                <div className="col-span-7 px-1.5 py-1">
                  {settings.bank_name}
                </div>
              </div>
              <div className="grid grid-cols-12 border-b border-black">
                <div className="col-span-5 border-r border-black px-1.5 py-1 font-semibold">
                  Bank A/C No :
                </div>
                <div className="col-span-7 px-1.5 py-1 tabular-nums">
                  {settings.bank_account_no}
                </div>
              </div>
              <div className="grid grid-cols-12 border-b border-black">
                <div className="col-span-5 border-r border-black px-1.5 py-1 font-semibold">
                  Bank IFSC Code :
                </div>
                <div className="col-span-7 px-1.5 py-1">
                  {settings.bank_ifsc}
                </div>
              </div>
              <div className="flex-1 px-2 py-1.5 min-h-[68px]">
                <div className="text-center font-bold">Terms &amp; Conditions</div>
                {settings.terms_and_conditions && (
                  <p className="mt-1 whitespace-pre-wrap text-[10.5px] leading-snug">
                    {settings.terms_and_conditions}
                  </p>
                )}
              </div>
            </div>

            {/* Middle column: Common Seal */}
            <div className="col-span-2 flex flex-col justify-end border-r border-black pb-3 text-center">
              <div className="text-[11px] font-medium">Common Seal</div>
            </div>

            {/* Right column: Totals + Certified + Signature */}
            <div className="col-span-5 flex flex-col">
              <div className="grid grid-cols-12 border-b border-black">
                <div className="col-span-7 border-r border-black px-2 py-1 font-semibold">
                  Total Amount Before Tax
                </div>
                <div className="col-span-5 px-2 py-1 text-right tabular-nums">
                  {formatINR(invoice.taxable_total)}
                </div>
              </div>
              <div className="grid grid-cols-12 border-b border-black">
                <div className="col-span-7 border-r border-black px-2 py-1 font-semibold">
                  Tax Amount (GST)
                </div>
                <div className="col-span-5 px-2 py-1 text-right tabular-nums">
                  {formatINR(invoice.gst_total)}
                </div>
              </div>
              <div className="grid grid-cols-12 border-b border-black">
                <div className="col-span-7 border-r border-black px-2 py-1 font-semibold">
                  Total Amount
                </div>
                <div className="col-span-5 px-2 py-1 text-right tabular-nums">
                  {formatINR(invoice.subtotal)}
                </div>
              </div>
              {Number(invoice.round_off) !== 0 && (
                <div className="grid grid-cols-12 border-b border-black">
                  <div className="col-span-7 border-r border-black px-2 py-1 font-semibold">
                    Round Off
                  </div>
                  <div className="col-span-5 px-2 py-1 text-right tabular-nums">
                    {Number(invoice.round_off) > 0 ? "+" : ""}
                    {formatINR(invoice.round_off)}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-12 border-b border-black bg-neutral-50 text-[12.5px] font-bold print:bg-transparent">
                <div className="col-span-7 border-r border-black px-2 py-1">
                  Grand Total
                </div>
                <div className="col-span-5 px-2 py-1 text-right tabular-nums">
                  ₹{formatINR(invoice.grand_total)}
                </div>
              </div>
              <div className="border-b border-black px-2 py-1 text-[10.5px]">
                Certified that the Particulars Given above are true
              </div>
              <div className="flex flex-1 flex-col justify-between px-2 py-2 text-center">
                <div
                  className="text-[11px] font-bold uppercase"
                  style={{ color: "#1d2b8a" }}
                >
                  For {settings.business_name} {settings.business_tagline}
                </div>
                <div className="my-2 flex h-[54px] items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/signature.png"
                    alt="Proprietor Signature"
                    className="max-h-[52px] w-auto object-contain"
                  />
                </div>
                <div className="text-right text-[11.5px] font-bold tracking-wide">
                  {settings.signatory_label || "PROPRIETOR"}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Delivery Slip Footer (No Prices) */
          <div className="grid grid-cols-12 text-[11.5px]">
            <div className="col-span-6 flex flex-col justify-between border-r border-black p-3 min-h-[120px]">
              <div className="font-semibold">
                Received the above goods in good condition.
              </div>
              <div className="mt-8 border-t border-black pt-1 text-center font-bold">
                Receiver&apos;s Signature &amp; Name
              </div>
            </div>
            <div className="col-span-6 flex flex-col justify-between p-3 text-center min-h-[120px]">
              <div
                className="text-[11px] font-bold uppercase"
                style={{ color: "#1d2b8a" }}
              >
                For {settings.business_name} {settings.business_tagline}
              </div>
              <div className="my-2 flex h-[52px] items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/signature.png"
                  alt="Proprietor Signature"
                  className="max-h-[50px] w-auto object-contain"
                />
              </div>
              <div className="text-right text-[11.5px] font-bold tracking-wide">
                {settings.signatory_label || "PROPRIETOR"}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
