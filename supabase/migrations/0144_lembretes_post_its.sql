-- 0144 — Lembretes pessoais em mural de post-its (04/12/2026, sócia)
-- O bloco "Lembretes" da tela Hoje era um campo de texto guardado no navegador. Passa a ser um mural: cada lembrete é um post-it,
-- e a bolinha conclui (o post-it sai do mural). Os lembretes ficam no banco para acompanhar a pessoa em qualquer computador.
-- São pessoais: só o dono lê e escreve (nem a administração enxerga pela tela). Não geram tarefa, aviso nem registro de auditoria.
-- Idempotente.

create table if not exists public.lembretes (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null default auth.uid() references public.perfis(id) on delete cascade,
  texto text not null check (char_length(btrim(texto)) between 1 and 280),
  criado_em timestamptz not null default now(),
  concluido_em timestamptz
);
create index if not exists lembretes_pendentes on public.lembretes (perfil_id, criado_em desc) where concluido_em is null;

alter table public.lembretes enable row level security;
drop policy if exists lembretes_dono on public.lembretes;
create policy lembretes_dono on public.lembretes for all to authenticated
  using (perfil_id = (select auth.uid()) and (select public.sou_equipe()))
  with check (perfil_id = (select auth.uid()) and (select public.sou_equipe()));
revoke all on public.lembretes from anon, public, authenticated;
grant select, insert, update, delete on public.lembretes to authenticated;
grant all on public.lembretes to service_role;

select 'ok 0144' as resultado, (select count(*) from public.lembretes) as lembretes;
