-- Migration 009: leitura pública do cartão pelo QR token
--
-- O cliente precisa reabrir o próprio cartão depois do cadastro, sem login e sem
-- o app do caixa. O `qr_token` já é a credencial dele: é o mesmo valor impresso no
-- QR que o admin escaneia. Quem tem o link, vê o cartão — é o modelo de um cartão
-- físico.
--
-- O que esta função expõe é deliberadamente mínimo (Constituição II / LGPD):
--   primeiro nome, número do cartão, selos, ciclos.
-- NUNCA: cpf, email, phone, cep, customer_id, card_id, consentimento.
--
-- `first_name` evita devolver o nome completo num endpoint sem autenticação.
-- `status` permite distinguir cartão ativo de cancelado sem vazar o motivo.

create or replace function public.public_card_by_token(p_qr_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, private, extensions, pg_temp
as $$
  select jsonb_build_object(
    'card_number', c.card_number,
    'qr_token', c.qr_token,
    'status', c.status,
    'first_name', split_part(trim(cu.full_name), ' ', 1),
    'stamps', c.stamps,
    'stamps_required', 5,
    'cycles_completed', c.cycles_completed
  )
    from public.loyalty_cards c
    join public.customers cu on cu.id = c.customer_id
   where c.qr_token = p_qr_token;
$$;

revoke all on function public.public_card_by_token(uuid) from public;
grant execute on function public.public_card_by_token(uuid) to anon, authenticated;

comment on function public.public_card_by_token(uuid) is
  'Leitura pública do cartão pelo QR token. Devolve só primeiro nome, número, selos e ciclos.';
