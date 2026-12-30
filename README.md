# TEE TEE CEE POS

Mobile-first **Next.js PWA** for **Tee Tee Cee Pavings & Hollow Bricks** — backed by **Supabase Free** and deployable on **Vercel (`₹0/mo`)**.

## Features Included
- **GST Tax Invoices (A4 PDF)** mirroring `KALA CANE.pdf` — with **TTC logo**, **Proprietor signature**, **single `GST` column** (no CGST/SGST split), **always GST-exclusive rate entry**, multi-item support, automatic round-off, and fixed typos (*Particulars*, *thousand*).
- **3 Separate FY-Aware Invoice Series:** `B2B/1/26-27`, `B2C/1/26-27`, `IGST/1/26-27` (atomic Postgres numbering, resets every April 1, customizable starting numbers in **Settings**).
- **A4 Delivery Slip / Challan** with one-click toggle to **hide or show prices** when printing.
- **Customer Khata** — customer balances, running ledger statement, printable statement, and **advance / partial / full payment** tracking (`Cash`, `UPI`, `Bank`).
- **Products Catalog** — manage items, HSN codes, units, and GST-exclusive rates.
- **CA Detailed Sales Report** — date range & type filter (`B2B`/`B2C`/`IGST`), **Excel (`.xlsx`)** (two sheets: *Detailed Sales* + *Invoice Summary*), **CSV**, and **printable PDF** matching your monthly statement format.
- **Owner + 1–2 Staff Accounts** (first registered account becomes `owner`; subsequent accounts default to `staff`).

---

## 1. Set Up Supabase (Free, ~3 minutes)
1. Create a free project at [supabase.com](https://supabase.com) (pick **Mumbai `ap-south-1`** region).
2. Open **SQL Editor → New Query**, paste the entire contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
3. Go to **Authentication → Providers → Email** — for quick yard/staff onboarding, you can temporarily disable **"Confirm email"** (or confirm accounts via email).
4. Copy **Project URL** and **anon public key** from **Project Settings → API Keys**.

## 2. Run Locally
1. Copy `.env.local.example` to `.env.local` and fill in your Supabase URL & anon key.
2. Start the app:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` → click **Create owner account** to register the first (Owner) user.
4. Go to **Settings → Invoice Numbering Counters** and set your exact starting numbers for **FY `26-27`** (`B2B`, `B2C`, `IGST`).

## 3. Deploy to Vercel (Free, ~2 minutes)
1. Push this repository to GitHub (make sure `.env.local` is gitignored — it is by default).
2. Import it in [vercel.com](https://vercel.com), set **Root Directory** to `pos-app`.
3. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Click **Deploy**.
5. *(Recommended)* In Supabase → **Authentication → URL Configuration**, set your Vercel domain as the **Site URL**.

## 4. Install on Mobile Phones (PWA)
- **Android (Chrome):** Open your Vercel URL → menu (`⋮`) → **Add to Home screen / Install app**.
- **iPhone (Safari):** Open your Vercel URL → Share icon → **Add to Home Screen**.

> **Supabase Free Tier Tip:** Projects pause only after **7 days of zero activity**. At ~15 bills/day it stays active continuously—just export your monthly Excel backup for your CA and keep an eye out if the business ever closes for more than 7 consecutive days.
