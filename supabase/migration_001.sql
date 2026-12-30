-- =====================================================================
-- Migration 001: Remove default 6810 HSN + Add Edit Invoice RPC
-- Safe to run on your existing Supabase database (no data loss).
-- =====================================================================

update public.business_settings set default_hsn = '' where id = 1 and default_hsn = '6810';
alter table public.business_settings alter column default_hsn set default '';
alter table public.products alter column hsn_code set default '';
alter table public.invoice_items alter column hsn_code set default '';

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
