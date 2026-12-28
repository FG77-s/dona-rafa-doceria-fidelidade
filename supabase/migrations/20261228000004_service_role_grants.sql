-- Migration 004: conceder privilégios de service_role nas tabelas públicas
--
-- Motivo: a migração 003 revoga todos os privilégios de anon/authenticated e
-- concede SELECT apenas para authenticated. A service_role (usada pelas Edge
-- Functions e por rotinas administrativas) ficou sem GRANT nenhum, então toda
-- leitura administrativa falha com 42501 "permission denied for table".
--
-- Aqui devolvemos à service_role o acesso administrativo completo, exceto nas
-- tabelas de auditoria, onde UPDATE/DELETE permanecem revogados de propósito
-- (append-only) — regra já aplicada na 003 e reafirmada no final.

grant usage on schema public to service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- audit_log continua append-only (a 003 já revogava; reafirmado aqui)
revoke update, delete, truncate on public.audit_log from service_role;

-- Tabelas criadas depois desta migração herdam os mesmos privilégios.
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
alter default privileges in schema public
  grant execute on functions to service_role;
