-- 0164 — Relatórios: modelos salvos do construtor de relatórios (01/01/2027)
-- Pedido da sócia: tela "Relatórios" em que a pessoa escolhe a base, marca as colunas, filtra, ordena, agrupa e sai em Excel ou PDF;
-- o formato pode ser guardado com um nome, só para quem criou ou para toda a equipe.
--
-- A tabela guarda só o FORMATO (colunas, filtros, ordem, agrupamento). Os dados de cada relatório são lidos na hora, com as regras de
-- acesso de quem está gerando: um modelo compartilhado não dá a ninguém acesso a dado que a pessoa já não enxergue.
--
-- Quem lê: quem criou; e toda a equipe, quando o modelo é compartilhado.
-- Quem grava: quem criou. Modelo compartilhado também pode ser alterado ou excluído por administradora.
--
-- Idempotente. Reversão: drop table public.relatorio_modelos;

begin;

create table if not exists public.relatorio_modelos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  base text not null,
  config jsonb not null default '{}'::jsonb,
  compartilhado boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint relatorio_modelos_nome_ck check (char_length(btrim(nome)) between 1 and 80),
  constraint relatorio_modelos_base_ck check (base ~ '^[a-z_]{2,30}$'),
  constraint relatorio_modelos_config_ck check (jsonb_typeof(config) = 'object' and pg_column_size(config) <= 16000)
);
comment on table public.relatorio_modelos is 'Modelos do construtor de relatórios (0164): só o formato (colunas, filtros, ordem, agrupamento). Os dados são lidos na hora, com o acesso de quem gera.';
create index if not exists relatorio_modelos_dono_idx on public.relatorio_modelos (created_by);

drop trigger if exists relatorio_modelos_carimbo on public.relatorio_modelos;
create trigger relatorio_modelos_carimbo before insert or update on public.relatorio_modelos for each row execute function public.carimbar2();

alter table public.relatorio_modelos enable row level security;
revoke all on public.relatorio_modelos from public, anon;
grant select, insert, update, delete on public.relatorio_modelos to authenticated;

drop policy if exists relatorio_modelos_sel on public.relatorio_modelos;
drop policy if exists relatorio_modelos_ins on public.relatorio_modelos;
drop policy if exists relatorio_modelos_upd on public.relatorio_modelos;
drop policy if exists relatorio_modelos_del on public.relatorio_modelos;
create policy relatorio_modelos_sel on public.relatorio_modelos for select to authenticated
  using ((select public.sou_equipe()) and (created_by = (select auth.uid()) or compartilhado));
create policy relatorio_modelos_ins on public.relatorio_modelos for insert to authenticated
  with check ((select public.sou_equipe()) and created_by = (select auth.uid()));
create policy relatorio_modelos_upd on public.relatorio_modelos for update to authenticated
  using ((select public.sou_equipe()) and (created_by = (select auth.uid()) or (compartilhado and (select public.sou_admin()))))
  with check ((select public.sou_equipe()) and (created_by = (select auth.uid()) or (compartilhado and (select public.sou_admin()))));
create policy relatorio_modelos_del on public.relatorio_modelos for delete to authenticated
  using ((select public.sou_equipe()) and (created_by = (select auth.uid()) or (compartilhado and (select public.sou_admin()))));

commit;

notify pgrst, 'reload schema';
