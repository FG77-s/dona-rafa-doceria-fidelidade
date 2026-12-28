-- Migration 005: RPC de emissão de cartão para uso exclusivo da service_role
--
-- Problema: public.admin_issue_card() chama private.require_admin(), que valida
-- o ator via private.current_actor() (request.jwt.claim.sub / auth.uid() /
-- app.actor_id). A service_role key usada pelas Edge Functions não é um JWT de
-- usuário Supabase, então is_admin() devolve false e a RPC falha com
-- "acesso negado" (42501).
--
-- Aqui criamos uma RPC que:
--   * só pode ser chamada por service_role (sem GRANT a anon/authenticated);
--   * reutiliza exatamente a mesma lógica idempotente de admin_issue_card;
--   * não depende de identidade de usuário.
--
-- Segurança: o controle de acesso deixa de ser "quem está logado" e passa a ser
-- "quem tem a service_role key", que nunca sai do servidor (Edge Function).
-- Nenhum cliente pode invocá-la: sem GRANT para anon/authenticated, o PostgREST
-- responde 404/permission denied para qualquer outra role.

create or replace function public.wallet_issue_card(p_customer_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_card public.loyalty_cards%rowtype;
  v_created boolean := false;
begin
  if not exists (select 1 from public.customers where id = p_customer_id) then
    raise exception 'cliente não encontrado' using errcode = 'P0002';
  end if;

  select * into v_card
    from public.loyalty_cards
   where customer_id = p_customer_id;

  if found and v_card.status = 'active' then
    return jsonb_build_object(
      'card_id', v_card.id,
      'card_number', v_card.card_number,
      'qr_token', v_card.qr_token,
      'status', v_card.status,
      'created', false
    );
  end if;

  if found then
    update public.loyalty_cards
       set status = 'active',
           revoked_at = null,
           qr_token = gen_random_uuid(),
           card_number = private.generate_card_number(),
           updated_at = now()
     where id = v_card.id
    returning * into v_card;
    v_created := true;
  else
    insert into public.loyalty_cards (customer_id, card_number, qr_token)
    values (p_customer_id, private.generate_card_number(), gen_random_uuid())
    returning * into v_card;
    v_created := true;
  end if;

  return jsonb_build_object(
    'card_id', v_card.id,
    'card_number', v_card.card_number,
    'qr_token', v_card.qr_token,
    'status', v_card.status,
    'created', v_created
  );
end;
$$;

-- Somente a service_role executa (nada para anon/authenticated).
revoke all on function public.wallet_issue_card(uuid) from public;
grant execute on function public.wallet_issue_card(uuid) to service_role;

-- Registro de auditoria: wallet_issue_card é chamada pelo servidor em nome do
-- sistema. O trigger de audit_log usa current_actor(), que fica nulo aqui;
-- a auditoria relevante (compra, resgate) segue nas RPCs administrativas.
comment on function public.wallet_issue_card(uuid) is
  'Emissão idempotente de cartão fidelidade para uso exclusivo da service_role (Edge Functions).';
