-- 0154 — Horas para toda a equipe; gestão de horas e Configurações com acesso próprio (09/12/2026)
-- Pedido da sócia (09/12, 11h22):
--   · Maria Eulália: Equipe e gestão › Horas e Configurações, com o que a sócia faz nessas duas telas;
--   · Dr. Luiz: Configurações (tipos de tarefa, cadeias de prazo etc.);
--   · todos os colaboradores: ver e editar as próprias horas; a edição depende de aprovação da Maria Eulália ou das sócias.
-- Como fica:
--   · acesso novo "horas_gestao": aprova lançamentos, vê e corrige as horas de todos, mantém as atividades;
--   · acesso novo "config_gestao": edita motivos de reagendamento, medidas de proteção, tipos de tarefa e cadeias de prazo
--     (quem já tem a área "equipe" continua podendo; cadeias de prazo eram só das sócias);
--   · cada pessoa já lia e gravava os próprios lançamentos (apont_sel/apont_wr); a tela é que passa a abrir para todos (front-end);
--   · a regra de aprovação já existia (ts_proteger_tg): lançamento de colaborador nasce "pendente" e, se editado depois de aprovado,
--     volta a "pendente". Só muda QUEM aprova: sócias ou "horas_gestao".
-- NÃO muda: tabelas de valor por hora (ts_tabelas_hora) e honorário do cliente continuam só das sócias; perfis continua só das sócias
--   (ninguém altera o próprio acesso); aprova_requisicoes() não foi tocada.
-- Idempotente. Reversão: recriar as políticas com sou_admin()/aprova_requisicoes(), reaplicar ts_aprovar e ts_proteger_tg com
--   public.sou_admin() e tirar 'horas_gestao'/'config_gestao' de perfis.acessos.

create or replace function public.gere_horas() returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_admin() or public.tem_acesso('horas_gestao') $$;
create or replace function public.pode_config_gestao() returns boolean
language sql stable security definer set search_path = public as $$
  select public.sou_admin() or public.tem_acesso('equipe') or public.tem_acesso('config_gestao') $$;
revoke all on function public.gere_horas() from public, anon;
revoke all on function public.pode_config_gestao() from public, anon;
grant execute on function public.gere_horas() to authenticated;
grant execute on function public.pode_config_gestao() to authenticated;

-- ---------- Horas ----------
drop policy if exists apont_sel on public.apontamentos_horas;
create policy apont_sel on public.apontamentos_horas for select
  using ((select public.sou_equipe()) and (public.tem_acesso('equipe') or (select public.gere_horas()) or colaborador_id = public.meu_colaborador()));
drop policy if exists apont_wr on public.apontamentos_horas;
create policy apont_wr on public.apontamentos_horas for all
  using ((select public.gere_horas()) or colaborador_id = public.meu_colaborador())
  with check ((select public.gere_horas()) or colaborador_id = public.meu_colaborador());
drop policy if exists ts_ativ_adm on public.ts_atividades;
create policy ts_ativ_adm on public.ts_atividades for all
  using ((select public.gere_horas())) with check ((select public.gere_horas()));

do $$
declare def text; novo text;
begin
  -- quem aprova
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'ts_aprovar';
  if def is null then raise exception 'ts_aprovar não existe'; end if;
  if def !~ 'gere_horas' then
    novo := replace(def, 'if not public.sou_admin() then raise exception ''Só administradores aprovam horas.''', 'if not public.gere_horas() then raise exception ''Só a gestão de horas aprova lançamentos.''');
    if novo = def then raise exception 'ts_aprovar: não achei a checagem de quem aprova'; end if;
    execute novo;
  end if;
  -- quem pode mexer no status e gravar sem voltar para "pendente"
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'ts_proteger_tg';
  if def is null then raise exception 'ts_proteger_tg não existe'; end if;
  if def !~ 'gere_horas' then
    novo := replace(def, 'public.sou_admin()', 'public.gere_horas()');
    if novo = def then raise exception 'ts_proteger_tg: não achei a checagem de administrador'; end if;
    execute novo;
  end if;
end $$;

-- ---------- Configurações da gestão ----------
drop policy if exists mr_adm on public.motivos_reagendamento;
create policy mr_adm on public.motivos_reagendamento for all using ((select public.pode_config_gestao())) with check ((select public.pode_config_gestao()));
drop policy if exists mo_adm on public.medidas_operacionais;
create policy mo_adm on public.medidas_operacionais for all using ((select public.pode_config_gestao())) with check ((select public.pode_config_gestao()));
drop policy if exists sla_adm on public.sla_tickets;
create policy sla_adm on public.sla_tickets for all using ((select public.pode_config_gestao())) with check ((select public.pode_config_gestao()));
drop policy if exists tt_adm on public.tipos_tarefa;
create policy tt_adm on public.tipos_tarefa for all using ((select public.pode_config_gestao())) with check ((select public.pode_config_gestao()));
drop policy if exists workflows_prazo_adm on public.workflows_prazo;
create policy workflows_prazo_adm on public.workflows_prazo for all using ((select public.pode_config_gestao())) with check ((select public.pode_config_gestao()));

-- ---------- quem recebe os acessos (decisão da sócia de 09/12) ----------
update public.perfis p
   set acessos = coalesce(p.acessos, '{}') || array(select k from unnest(array['horas_gestao', 'config_gestao']) k where k <> all (coalesce(p.acessos, '{}')))
  from public.colaboradores c
 where c.perfil_id = p.id and c.ativo is distinct from false and c.nome ilike 'Maria Eul%' and p.papel = 'colaborador'
   and not (coalesce(p.acessos, '{}') @> array['horas_gestao', 'config_gestao']);
update public.perfis p
   set acessos = coalesce(p.acessos, '{}') || array['config_gestao']
  from public.colaboradores c
 where c.perfil_id = p.id and c.ativo is distinct from false and c.nome ilike 'Luiz Carlos%' and p.papel = 'colaborador'
   and not (coalesce(p.acessos, '{}') @> array['config_gestao']);

select 'ok 0154' as resultado;
