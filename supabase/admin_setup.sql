-- Executar no Supabase Dashboard > SQL Editor
-- Projeto: bhxopyenvzenwurnyekc (Cartao Fidelidade, production)

-- Substitua <UUID-DO-USUARIO> pelo UUID que você anotou no Authentication > Users
INSERT INTO public.administrators (id, email, role, active)
VALUES ('<UUID-DO-USUARIO>', 'admin@dona-rafa.com.br', 'owner', true)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  role = EXCLUDED.role,
  active = EXCLUDED.active;

-- Verificação: confirme que o admin aparece na lista
SELECT id, email, role, active, created_at FROM public.administrators ORDER BY created_at DESC;
