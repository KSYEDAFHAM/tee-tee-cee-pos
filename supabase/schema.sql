-- =====================================================================
-- TEE TEE CEE POS — Supabase (PostgreSQL) Schema
-- Run this entire file once in Supabase Dashboard → SQL Editor → New Query
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. Profiles (Owner + 1-2 Staff accounts)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  select count(*) into v_count from public.profiles;
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case when v_count = 0 then 'owner' else 'staff' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------
-- 2. Business Settings (single row id = 1)
-- ---------------------------------------------------------------------
create table if not exists public.business_settings (
  id int primary key default 1 check (id = 1),
  business_name text not null,
  business_tagline text not null default 'PAVINGS & HOLLOW BRICKS',
  address text not null,
  phone text not null,
  gstin text not null,
  state_name text not null default 'Kerala',
  state_code text not null default '32',
  bank_name text not null default '',
  bank_account_no text not null default '',
  bank_ifsc text not null default '',
  terms_and_conditions text not null default '',
  default_hsn text not null default '',
  default_tax_rate numeric(5,2) not null default 18,
  signatory_label text not null default 'PROPRIETOR',
  updated_at timestamptz not null default now()
);

insert into public.business_settings (
  id,
  business_name,
  business_tagline,
  address,
  phone,
  gstin,
  state_name,
  state_code,
  bank_name,
  bank_account_no,
  bank_ifsc,
  terms_and_conditions,
  default_hsn,
  default_tax_rate,
  signatory_label
) values (
  1,
  'Tee Tee Cee',
  'PAVINGS & HOLLOW BRICKS',
  '534 A, B, MOOCHIKKAL, POOKOTTUMPADAM, AMARAMBALAM, MALAPPURAM - 679332',
  '+91 95399 27927',
  '32DKCPK6649L1ZU',
  'Kerala',
  '32',
  'State Bank of India',
  '42018544789',
  'SBIN0070775',
  '',
  '',
  18,
  'PROPRIETOR'
) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. Invoice Counters (separate B2B / B2C / IGST per Financial Year)
-- ---------------------------------------------------------------------
create table if not exists public.invoice_counters (
  invoice_type text not null check (invoice_type in ('B2B', 'B2C', 'IGST')),
  financial_year text not null, -- e.g. '26-27'
  next_number int not null default 1 check (next_number >= 1),
  updated_at timestamptz not null default now(),
  primary key (invoice_type, financial_year)
);

-- Seed current FY 26-27 counters (editable in Settings)
insert into public.invoice_counters (invoice_type, financial_year, next_number)
values
  ('B2B', '26-27', 1),
  ('B2C', '26-27', 1),
  ('IGST', '26-27', 1)
on conflict (invoice_type, financial_year) do nothing;

-- ---------------------------------------------------------------------
-- 4. Customers (Khata Parties)
-- ---------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  phone text not null default '',
  gstin text not null default '',
  state_name text not null default 'Kerala',
  state_code text not null default '32',
  customer_type text not null default 'B2C' check (customer_type in ('B2B', 'B2C', 'IGST')),
  opening_balance numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_name on public.customers (lower(name));

-- ---------------------------------------------------------------------
-- 5. Products Catalog
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'HOLLOW BRICKS',
  name text not null,
  hsn_code text not null default '',
  unit text not null default 'Nos',
  rate numeric(12,2) not null default 0 check (rate >= 0), -- GST-exclusive rate
  tax_rate numeric(5,2) not null default 18 check (tax_rate >= 0 and tax_rate <= 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. Invoices & Line Items (Single GST column, GST-exclusive entry)
-- ---------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_type text not null check (invoice_type in ('B2B', 'B2C', 'IGST')),
  financial_year text not null,
  sequence_number int not null,
  invoice_no text not null unique, -- e.g. 'B2B/1/26-27'
  invoice_date date not null default current_date,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_address text not null default '',
  customer_phone text not null default '',
  customer_gstin text not null default '',
  state_name text not null default 'Kerala',
  state_code text not null default '32',
  vehicle_number text not null default '',
  delivery_address text not null default '',
  taxable_total numeric(12,2) not null default 0,
  gst_total numeric(12,2) not null default 0,
  subtotal numeric(12,2) not null default 0,
  round_off numeric(12,2) not null default 0,
  grand_total numeric(12,2) not null default 0,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_invoices_date on public.invoices (invoice_date desc);
create index if not exists idx_invoices_customer on public.invoices (customer_id);
create index if not exists idx_invoices_type_fy on public.invoices (invoice_type, financial_year);

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  line_no int not null,
  category text not null default '',
  item_name text not null,
  hsn_code text not null default '',
  unit text not null default 'Nos',
  qty numeric(12,3) not null check (qty > 0),
  rate numeric(12,2) not null check (rate >= 0), -- GST-exclusive rate
  taxable_amount numeric(12,2) not null,
  tax_rate numeric(5,2) not null default 18,
  gst_amount numeric(12,2) not null,
  line_total numeric(12,2) not null
);

create index if not exists idx_invoice_items_invoice on public.invoice_items (invoice_id);

-- ---------------------------------------------------------------------
-- 7. Payments (Customer Khata / Advances / Partial Payments)
-- ---------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  invoice_id uuid references public.invoices(id) on delete set null,
  payment_date date not null default current_date,
  amount numeric(12,2) not null check (amount > 0),
  mode text not null check (mode in ('Cash', 'UPI', 'Bank')),
  reference_no text not null default '',
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_customer on public.payments (customer_id);
create index if not exists idx_payments_date on public.payments (payment_date desc);

-- ---------------------------------------------------------------------
-- 8. Atomic Invoice Creation RPC (prevents duplicate invoice numbers)
-- ---------------------------------------------------------------------
create or replace function public.create_invoice_atomic(
  p_invoice jsonb,
  p_items jsonb,
  p_initial_payment jsonb default null
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_date date;
  v_month int;
  v_year int;
  v_fy_start int;
  v_fy text;
  v_seq int;
  v_invoice_no text;
  v_item jsonb;
  v_line_no int := 0;
  v_taxable numeric(12,2);
  v_gst numeric(12,2);
  v_line_total numeric(12,2);
  v_taxable_total numeric(12,2) := 0;
  v_gst_total numeric(12,2) := 0;
  v_subtotal numeric(12,2) := 0;
  v_round_off numeric(12,2) := 0;
  v_grand_total numeric(12,2) := 0;
  v_apply_round_off boolean := false;
  v_customer_id uuid;
  v_created public.invoices;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Invoice must contain at least one item';
  end if;

  v_type := upper(coalesce(p_invoice->>'invoice_type', 'B2C'));
  if v_type not in ('B2B', 'B2C', 'IGST') then
    raise exception 'Invalid invoice type: %', v_type;
  end if;

  v_date := coalesce((p_invoice->>'invoice_date')::date, current_date);
  v_month := extract(month from v_date)::int;
  v_year := extract(year from v_date)::int;
  -- Indian Financial Year: April 1 to March 31
  if v_month >= 4 then
    v_fy_start := v_year;
  else
    v_fy_start := v_year - 1;
  end if;
  v_fy := right(v_fy_start::text, 2) || '-' || right((v_fy_start + 1)::text, 2);

  -- Ensure counter row exists and atomically claim next number
  insert into public.invoice_counters (invoice_type, financial_year, next_number)
  values (v_type, v_fy, 2)
  on conflict (invoice_type, financial_year)
  do update set
    next_number = public.invoice_counters.next_number + 1,
    updated_at = now()
  returning next_number - 1 into v_seq;

  v_invoice_no := v_type || '/' || v_seq::text || '/' || v_fy;

  -- Compute authoritative GST-exclusive totals on server
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_taxable := round(((v_item->>'qty')::numeric * (v_item->>'rate')::numeric), 2);
    v_gst := round((v_taxable * coalesce((v_item->>'tax_rate')::numeric, 18) / 100), 2);
    v_line_total := v_taxable + v_gst;
    v_taxable_total := v_taxable_total + v_taxable;
    v_gst_total := v_gst_total + v_gst;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_apply_round_off := coalesce((p_invoice->>'apply_round_off')::boolean, true);
  if v_apply_round_off then
    v_grand_total := round(v_subtotal, 0);
    v_round_off := round(v_grand_total - v_subtotal, 2);
  else
    v_grand_total := v_subtotal;
    v_round_off := 0;
  end if;

  if coalesce(p_invoice->>'customer_id', '') <> '' then
    v_customer_id := (p_invoice->>'customer_id')::uuid;
  end if;

  insert into public.invoices (
    invoice_type,
    financial_year,
    sequence_number,
    invoice_no,
    invoice_date,
    customer_id,
    customer_name,
    customer_address,
    customer_phone,
    customer_gstin,
    state_name,
    state_code,
    vehicle_number,
    delivery_address,
    taxable_total,
    gst_total,
    subtotal,
    round_off,
    grand_total,
    notes,
    created_by
  ) values (
    v_type,
    v_fy,
    v_seq,
    v_invoice_no,
    v_date,
    v_customer_id,
    coalesce(p_invoice->>'customer_name', 'Walk-in Customer'),
    coalesce(p_invoice->>'customer_address', ''),
    coalesce(p_invoice->>'customer_phone', ''),
    upper(coalesce(p_invoice->>'customer_gstin', '')),
    coalesce(p_invoice->>'state_name', 'Kerala'),
    coalesce(p_invoice->>'state_code', '32'),
    upper(coalesce(p_invoice->>'vehicle_number', '')),
    coalesce(p_invoice->>'delivery_address', ''),
    v_taxable_total,
    v_gst_total,
    v_subtotal,
    v_round_off,
    v_grand_total,
    coalesce(p_invoice->>'notes', ''),
    auth.uid()
  ) returning * into v_created;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_line_no := v_line_no + 1;
    v_taxable := round(((v_item->>'qty')::numeric * (v_item->>'rate')::numeric), 2);
    v_gst := round((v_taxable * coalesce((v_item->>'tax_rate')::numeric, 18) / 100), 2);
    v_line_total := v_taxable + v_gst;

    insert into public.invoice_items (
      invoice_id,
      product_id,
      line_no,
      category,
      item_name,
      hsn_code,
      unit,
      qty,
      rate,
      taxable_amount,
      tax_rate,
      gst_amount,
      line_total
    ) values (
      v_created.id,
      case when coalesce(v_item->>'product_id', '') <> '' then (v_item->>'product_id')::uuid else null end,
      v_line_no,
      coalesce(v_item->>'category', ''),
      v_item->>'item_name',
      coalesce(v_item->>'hsn_code', ''),
      coalesce(nullif(v_item->>'unit', ''), 'Nos'),
      (v_item->>'qty')::numeric,
      (v_item->>'rate')::numeric,
      v_taxable,
      coalesce((v_item->>'tax_rate')::numeric, 18),
      v_gst,
      v_line_total
    );
  end loop;

  if p_initial_payment is not null
     and coalesce((p_initial_payment->>'amount')::numeric, 0) > 0
     and v_customer_id is not null then
    insert into public.payments (
      customer_id,
      invoice_id,
      payment_date,
      amount,
      mode,
      reference_no,
      notes,
      created_by
    ) values (
      v_customer_id,
      v_created.id,
      coalesce((p_initial_payment->>'payment_date')::date, v_date),
      (p_initial_payment->>'amount')::numeric,
      coalesce(nullif(p_initial_payment->>'mode', ''), 'Cash'),
      coalesce(p_initial_payment->>'reference_no', ''),
      coalesce(nullif(p_initial_payment->>'notes', ''), 'Payment at billing for ' || v_invoice_no),
      auth.uid()
    );
  end if;

  return v_created;
end;
$$;

grant execute on function public.create_invoice_atomic(jsonb, jsonb, jsonb) to authenticated;

-- Atomic Invoice Update RPC (preserves invoice_no / series / FY)
create or replace function public.update_invoice_atomic(
  p_invoice_id uuid,
  p_invoice jsonb,
  p_items jsonb
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.invoices;
  v_date date;
  v_item jsonb;
  v_line_no int := 0;
  v_taxable numeric(12,2);
  v_gst numeric(12,2);
  v_line_total numeric(12,2);
  v_taxable_total numeric(12,2) := 0;
  v_gst_total numeric(12,2) := 0;
  v_subtotal numeric(12,2) := 0;
  v_round_off numeric(12,2) := 0;
  v_grand_total numeric(12,2) := 0;
  v_apply_round_off boolean := true;
  v_customer_id uuid;
  v_updated public.invoices;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_existing from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice not found';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Invoice must contain at least one item';
  end if;

  v_date := coalesce((p_invoice->>'invoice_date')::date, v_existing.invoice_date);

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_taxable := round(((v_item->>'qty')::numeric * (v_item->>'rate')::numeric), 2);
    v_gst := round((v_taxable * coalesce((v_item->>'tax_rate')::numeric, 18) / 100), 2);
    v_line_total := v_taxable + v_gst;
    v_taxable_total := v_taxable_total + v_taxable;
    v_gst_total := v_gst_total + v_gst;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_apply_round_off := coalesce((p_invoice->>'apply_round_off')::boolean, true);
  if v_apply_round_off then
    v_grand_total := round(v_subtotal, 0);
    v_round_off := round(v_grand_total - v_subtotal, 2);
  else
    v_grand_total := v_subtotal;
    v_round_off := 0;
  end if;

  if coalesce(p_invoice->>'customer_id', '') <> '' then
    v_customer_id := (p_invoice->>'customer_id')::uuid;
  else
    v_customer_id := null;
  end if;

  update public.invoices set
    invoice_date = v_date,
    customer_id = v_customer_id,
    customer_name = coalesce(nullif(p_invoice->>'customer_name', ''), v_existing.customer_name),
    customer_address = coalesce(p_invoice->>'customer_address', ''),
    customer_phone = coalesce(p_invoice->>'customer_phone', ''),
    customer_gstin = upper(coalesce(p_invoice->>'customer_gstin', '')),
    state_name = coalesce(nullif(p_invoice->>'state_name', ''), v_existing.state_name),
    state_code = coalesce(nullif(p_invoice->>'state_code', ''), v_existing.state_code),
    vehicle_number = upper(coalesce(p_invoice->>'vehicle_number', '')),
    delivery_address = coalesce(p_invoice->>'delivery_address', ''),
    taxable_total = v_taxable_total,
    gst_total = v_gst_total,
    subtotal = v_subtotal,
    round_off = v_round_off,
    grand_total = v_grand_total,
    notes = coalesce(p_invoice->>'notes', ''),
    updated_at = now()
  where id = p_invoice_id
  returning * into v_updated;

  delete from public.invoice_items where invoice_id = p_invoice_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_line_no := v_line_no + 1;
    v_taxable := round(((v_item->>'qty')::numeric * (v_item->>'rate')::numeric), 2);
    v_gst := round((v_taxable * coalesce((v_item->>'tax_rate')::numeric, 18) / 100), 2);
    v_line_total := v_taxable + v_gst;

    insert into public.invoice_items (
      invoice_id,
      product_id,
      line_no,
      category,
      item_name,
      hsn_code,
      unit,
      qty,
      rate,
      taxable_amount,
      tax_rate,
      gst_amount,
      line_total
    ) values (
      p_invoice_id,
      case when coalesce(v_item->>'product_id', '') <> '' then (v_item->>'product_id')::uuid else null end,
      v_line_no,
      coalesce(v_item->>'category', ''),
      v_item->>'item_name',
      coalesce(v_item->>'hsn_code', ''),
      coalesce(nullif(v_item->>'unit', ''), 'Nos'),
      (v_item->>'qty')::numeric,
      (v_item->>'rate')::numeric,
      v_taxable,
      coalesce((v_item->>'tax_rate')::numeric, 18),
      v_gst,
      v_line_total
    );
  end loop;

  return v_updated;
end;
$$;

grant execute on function public.update_invoice_atomic(uuid, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 9. Row Level Security (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.business_settings enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;

-- Profiles
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (true);
create policy "profiles_update_owner" on public.profiles
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- Business Settings
create policy "settings_select_authenticated" on public.business_settings
  for select to authenticated using (true);
create policy "settings_update_owner" on public.business_settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- Invoice Counters
create policy "counters_select_authenticated" on public.invoice_counters
  for select to authenticated using (true);
create policy "counters_insert_owner" on public.invoice_counters
  for insert to authenticated with check (public.is_owner());
create policy "counters_update_owner" on public.invoice_counters
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- Customers
create policy "customers_select_authenticated" on public.customers
  for select to authenticated using (true);
create policy "customers_insert_authenticated" on public.customers
  for insert to authenticated with check (true);
create policy "customers_update_authenticated" on public.customers
  for update to authenticated using (true) with check (true);
create policy "customers_delete_owner" on public.customers
  for delete to authenticated using (public.is_owner());

-- Products
create policy "products_select_authenticated" on public.products
  for select to authenticated using (true);
create policy "products_insert_authenticated" on public.products
  for insert to authenticated with check (true);
create policy "products_update_authenticated" on public.products
  for update to authenticated using (true) with check (true);
create policy "products_delete_owner" on public.products
  for delete to authenticated using (public.is_owner());

-- Invoices & Items
create policy "invoices_select_authenticated" on public.invoices
  for select to authenticated using (true);
create policy "invoices_insert_authenticated" on public.invoices
  for insert to authenticated with check (true);
create policy "invoices_update_authenticated" on public.invoices
  for update to authenticated using (true) with check (true);
create policy "invoices_delete_owner" on public.invoices
  for delete to authenticated using (public.is_owner());

create policy "invoice_items_select_authenticated" on public.invoice_items
  for select to authenticated using (true);
create policy "invoice_items_insert_authenticated" on public.invoice_items
  for insert to authenticated with check (true);
create policy "invoice_items_update_authenticated" on public.invoice_items
  for update to authenticated using (true) with check (true);
create policy "invoice_items_delete_owner" on public.invoice_items
  for delete to authenticated using (public.is_owner());

-- Payments
create policy "payments_select_authenticated" on public.payments
  for select to authenticated using (true);
create policy "payments_insert_authenticated" on public.payments
  for insert to authenticated with check (true);
create policy "payments_update_owner" on public.payments
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "payments_delete_owner" on public.payments
  for delete to authenticated using (public.is_owner());
