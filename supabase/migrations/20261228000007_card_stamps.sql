-- Migration 007: estado de selos do cartão fidelidade
--
-- O cartão passa a ter 5 selos. Cada compra registrada (admin_register_purchase)
-- marca um selo. Ao completar 5, o ciclo fecha e o cliente ganha o prêmio, e os
-- selos voltam a zero.
--
-- Por que uma coluna nova em vez de derivar de purchases: o ciclo é fechado e
-- reiniciado com abatimento (recompensa entregue), então o número de compras
-- totais não corresponde ao número de selos do ciclo atual. O contador precisa
-- ser materializado.
--
-- stamps é sempre 0..4 (nunca 5): ao marcar o 5º, o ciclo fecha e zera.

alter table public.loyalty_cards
  add column if not exists stamps integer not null default 0,
  add column if not exists cycles_completed integer not null default 0,
  add column if not exists last_stamp_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'loyalty_cards_stamps_range'
       and conrelid = 'public.loyalty_cards'::regclass
  ) then
    alter table public.loyalty_cards
      add constraint loyalty_cards_stamps_range
      check (stamps >= 0 and stamps < 5);
  end if;
end $$;

comment on column public.loyalty_cards.stamps is
  'Selos marcados no ciclo atual (0..4). O 5o selo fecha o ciclo e volta a 0.';
comment on column public.loyalty_cards.cycles_completed is
  'Quantos ciclos de 5 selos o cliente já completou.';

-- ---------------------------------------------------------------------------
-- Marcar selo: chamada pelo app do admin quando escaneia o QR do cartão.
--
-- É idempotente por natureza: cada chamada é uma compra, e a compra já tem
-- idempotency_key. Este RPC não registra valor, apenas avança o selo, então
-- expõe tudo que a Edge Function precisa para atualizar a Google Wallet.
-- ---------------------------------------------------------------------------
create or replace function public.wallet_stamp_card(p_customer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_card public.loyalty_cards%rowtype;
  v_stamps int;
  v_cycles int;
  v_closed boolean := false;
begin
  select * into v_card
    from public.loyalty_cards
   where customer_id = p_customer_id
     and status = 'active';

  if not found then
    raise exception 'cartão ativo não encontrado' using errcode = 'P0002';
  end if;

  v_stamps := v_card.stamps + 1;

  if v_stamps >= 5 then
    v_stamps := 0;
    v_cycles := v_card.cycles_completed + 1;
    v_closed := true;
  else
    v_cycles := v_card.cycles_completed;
  end if;

  update public.loyalty_cards
     set stamps = v_stamps,
         cycles_completed = v_cycles,
         last_stamp_at = now(),
         updated_at = now()
   where id = v_card.id
  returning * into v_card;

  return jsonb_build_object(
    'card_id', v_card.id,
    'customer_id', v_card.customer_id,
    'card_number', v_card.card_number,
    'qr_token', v_card.qr_token,
    'stamps', v_card.stamps,
    'stamps_required', 5,
    'cycles_completed', v_card.cycles_completed,
    'cycle_closed', v_closed
  );
end;
$$;

revoke all on function public.wallet_stamp_card(uuid) from public;
grant execute on function public.wallet_stamp_card(uuid) to service_role;

comment on function public.wallet_stamp_card(uuid) is
  'Avança um selo no ciclo atual. Fecha e reinicia o ciclo ao atingir 5. Uso exclusivo da service_role.';

-- Leitura do estado para a Edge Function e para o front.
create or replace function public.wallet_card_state(p_card_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, private, extensions, pg_temp
as $$
  select jsonb_build_object(
    'card_id', c.id,
    'customer_id', c.customer_id,
    'card_number', c.card_number,
    'qr_token', c.qr_token,
    'status', c.status,
    'stamps', c.stamps,
    'stamps_required', 5,
    'cycles_completed', c.cycles_completed,
    'points_balance', cu.points_balance,
    'full_name', cu.full_name
  )
    from public.loyalty_cards c
    join public.customers cu on cu.id = c.customer_id
   where c.id = p_card_id;
$$;

revoke all on function public.wallet_card_state(uuid) from public;
grant execute on function public.wallet_card_state(uuid) to service_role;
