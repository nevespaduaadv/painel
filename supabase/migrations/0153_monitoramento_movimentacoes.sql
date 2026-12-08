-- 0153 — Monitoramento: intimações do CPF/CNPJ só na aba Monitoramento; avisos para a responsável; trava de acesso em duas views (08/12/2026)
-- Decisão da sócia (07/12, 23h41): "os que vêm de CPF/CNPJ sempre no monitoramento apenas"; "todo ele vai para a doutora Natasha";
-- a rotina manual de checagem da aba fica como está.
--
-- 1. publicacoes.monitoramento (novo): marca a intimação capturada pelo Sync em processo achado pelo monitoramento do CPF/CNPJ
--    (número em sync_encontrados). Ela sai da aba Publicações, dos contadores e do aviso da controller, e passa a aparecer só na aba
--    Monitoramento, por cliente. Vale também para processo já cadastrado no sistema (decisão da sócia).
--    Exceção: o alerta de "Intimação no portal" (0146, bruto.fonte = 'movimento') continua em Publicações. Ele não vem do CPF/CNPJ:
--    é gerado pelo sistema, só para processo ativo cadastrado, quando o andamento mostra intimação sem publicação no Diário.
--    O alerta do portal deixa de contar a intimação do monitoramento como "já publicada", para não ser abafado por ela.
-- 2. Marcar como vista usa publicacao_tratar(id, 'ciencia') (histórico normal). "Enviar para Publicações" só desmarca a coluna.
-- 3. monitoramento_avisar_responsavel(): de hora em hora (8h29–19h29 de Brasília), UM aviso no sino de quem responde pelo monitoramento
--    (escritorio('juridico').dados.monitoramento_id) quando houver movimentação nova ou processo novo encontrado desde o último aviso.
-- 4. Responsável pelo monitoramento: Natasha (configuração, clientes já monitorados e tarefa/registro do cliente novo).
-- 5. Segurança: v_tarefas e v_processos tinham sido recriadas pelas 0102/0103/0141 sem security_invoker (a opção se perde em
--    "create or replace view" sem WITH) e ficaram legíveis sem login pela chave pública. Volta a trava e sai o acesso de anon.
--    Efeito para a equipe: horas_apontadas em v_tarefas volta a seguir a regra do apontamento (cada um vê as próprias; sócias veem todas).
-- Idempotente. Nada sai do sistema; nenhuma tarefa é criada ou concluída.
-- Reversão: select cron.unschedule(jobid) from cron.job where jobname = 'monitoramento-aviso-np'; drop function public.monitoramento_avisar_responsavel(boolean);
--   update public.publicacoes set monitoramento = false where monitoramento; drop trigger publicacoes_monitoramento on public.publicacoes;
--   drop trigger sync_encontrados_monitoramento on public.sync_encontrados; reaplicar fluxo_novo_cliente da 0150 e publicacoes_avisar_responsavel da 0152.
--   (As views podem ficar com a coluna a mais. NÃO desfazer o item 5.)

-- ---------- 5. trava de acesso (primeiro, por ser o mais urgente) ----------
alter view public.v_tarefas set (security_invoker = true);
alter view public.v_processos set (security_invoker = true);
revoke all on public.v_tarefas, public.v_processos from anon;

-- ---------- 1. coluna, regra e gatilhos ----------
alter table public.publicacoes add column if not exists monitoramento boolean not null default false;
comment on column public.publicacoes.monitoramento is 'Intimação capturada em processo achado pelo monitoramento do CPF/CNPJ do cliente: aparece só na aba Monitoramento (0153).';
create index if not exists publicacoes_monitoramento_idx on public.publicacoes (created_at desc) where monitoramento;

create or replace function public.publicacao_e_do_monitoramento(p_id bigint, p_numero text, p_bruto jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_id, 0) < 0
     and coalesce(p_bruto ->> 'fonte', '') <> 'movimento'
     and exists (select 1 from public.sync_encontrados e where e.numero = regexp_replace(coalesce(p_numero, ''), '[^0-9]', '', 'g')) $$;
revoke all on function public.publicacao_e_do_monitoramento(bigint, text, jsonb) from public, anon, authenticated;

create or replace function public.publicacoes_monitoramento_tg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.monitoramento := public.publicacao_e_do_monitoramento(new.id, new.numero_processo, new.bruto);
  return new;
end $$;
drop trigger if exists publicacoes_monitoramento on public.publicacoes;
create trigger publicacoes_monitoramento before insert on public.publicacoes for each row execute function public.publicacoes_monitoramento_tg();

-- processo que entra agora na lista de encontrados: as intimações dele que já tinham chegado pelo Sync passam para o Monitoramento
create or replace function public.sync_encontrados_monitoramento_tg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.publicacoes p set monitoramento = true
   where p.numero_processo_digitos = new.numero and p.id < 0 and not p.monitoramento and coalesce(p.bruto ->> 'fonte', '') <> 'movimento';
  return new;
end $$;
drop trigger if exists sync_encontrados_monitoramento on public.sync_encontrados;
create trigger sync_encontrados_monitoramento after insert on public.sync_encontrados for each row execute function public.sync_encontrados_monitoramento_tg();

-- o que já existe
update public.publicacoes p set monitoramento = true
 where not p.monitoramento and public.publicacao_e_do_monitoramento(p.id, p.numero_processo, p.bruto);

-- ---------- views: a coluna aparece em v_publicacoes; resumo, tempestividade e a contagem da ficha do processo ignoram o monitoramento ----------
do $$
declare def text; novo text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'v_publicacoes' and column_name = 'monitoramento') then
    def := pg_get_viewdef('public.v_publicacoes'::regclass, true);
    execute 'create or replace view public.v_publicacoes with (security_invoker = true) as select x.*, p.monitoramento from (' || rtrim(def, E'; \n') || ') x join public.publicacoes p on p.id = x.id';
  end if;

  def := pg_get_viewdef('public.v_publicacoes_resumo'::regclass, true);
  if def !~ 'monitoramento' then
    novo := regexp_replace(def, 'FROM publicacoes;\s*$', 'FROM publicacoes WHERE NOT publicacoes.monitoramento');
    if novo = def then raise exception 'v_publicacoes_resumo: não achei o ponto para excluir o monitoramento'; end if;
    execute 'create or replace view public.v_publicacoes_resumo with (security_invoker = true) as ' || novo;
  end if;

  def := pg_get_viewdef('public.v_publicacoes_tempestividade'::regclass, true);
  if def !~ 'monitoramento' then
    novo := replace(def, 'FROM publicacoes p', 'FROM publicacoes p WHERE NOT p.monitoramento');
    if novo = def then raise exception 'v_publicacoes_tempestividade: não achei o ponto para excluir o monitoramento'; end if;
    execute 'create or replace view public.v_publicacoes_tempestividade with (security_invoker = true) as ' || novo;
  end if;

  def := pg_get_viewdef('public.v_processos'::regclass, true);
  if def !~ 'monitoramento' then
    novo := replace(def, 'pb.providencia IS NULL', 'pb.providencia IS NULL AND NOT pb.monitoramento');
    if novo = def then raise exception 'v_processos: não achei a contagem de publicações pendentes'; end if;
    execute 'create or replace view public.v_processos with (security_invoker = true) as ' || novo;
  end if;
end $$;

-- ---------- aviso da controller (0152) e alerta do portal (0146) deixam de contar o que é do monitoramento ----------
create or replace function public.publicacoes_avisar_responsavel(p_gravar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_colab uuid; v_perfil uuid; v_nome text; v_desde timestamptz; v_novas int; v_fila int;
begin
  select c.id, c.perfil_id, c.nome into v_colab, v_perfil, v_nome
    from public.escritorio e join public.colaboradores c
      on c.id::text = coalesce(nullif(e.dados->>'publicacoes_id', ''), nullif(e.dados->>'conferencia_protocolo_id', ''))
   where e.id = 'juridico' and c.ativo is distinct from false;
  if v_perfil is null then return jsonb_build_object('ok', false, 'motivo', 'responsável pelas publicações não definida ou sem login'); end if;

  select max(n.criado_em) into v_desde from public.notificacoes n
   where n.perfil_id = v_perfil and n.link = '#publicacoes' and n.titulo ~ 'para analisar$';
  v_desde := coalesce(v_desde, date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');

  select count(*) into v_novas from public.publicacoes p
   where p.created_at > v_desde and p.providencia is null and not coalesce(p.ignorada, false) and not p.monitoramento;
  select count(*) into v_fila from public.publicacoes p where p.providencia is null and not coalesce(p.ignorada, false) and not p.monitoramento;

  if v_novas > 0 and p_gravar then
    insert into public.notificacoes (perfil_id, titulo, texto, link)
    values (v_perfil,
            case when v_novas = 1 then '1 publicação nova para analisar' else v_novas || ' publicações novas para analisar' end,
            'Chegaram desde ' || to_char(v_desde at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || '. Na fila: ' || v_fila || ' sem tratamento.',
            '#publicacoes');
  end if;
  return jsonb_build_object('ok', true, 'responsavel', v_nome, 'desde', v_desde, 'novas', v_novas, 'fila', v_fila, 'avisou', v_novas > 0 and p_gravar);
end $$;
revoke all on function public.publicacoes_avisar_responsavel(boolean) from public, anon, authenticated;
grant execute on function public.publicacoes_avisar_responsavel(boolean) to service_role;

do $$
declare src text; novo text;
begin
  select p.prosrc into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'sync_alertar_intimacoes_portal';
  if src is null or src ~ 'u\.monitoramento' then return; end if;
  novo := replace(src, 'where u.processo_id = it.processo_id and coalesce(', 'where u.processo_id = it.processo_id and not u.monitoramento and coalesce(');
  if novo = src then raise exception 'sync_alertar_intimacoes_portal: não achei o ponto para ignorar o monitoramento'; end if;
  execute 'create or replace function public.sync_alertar_intimacoes_portal(p_gravar boolean default true) returns jsonb language plpgsql security definer set search_path = public as ' || quote_literal(novo);
end $$;

-- ---------- 3. aviso para quem responde pelo monitoramento ----------
create or replace function public.monitoramento_avisar_responsavel(p_gravar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_perfil uuid; v_nome text; v_desde timestamptz; v_mov int; v_proc int; v_cli text; v_ncli int; v_tit text;
begin
  select c.perfil_id, c.nome into v_perfil, v_nome
    from public.escritorio e join public.colaboradores c on c.id::text = nullif(e.dados->>'monitoramento_id', '')
   where e.id = 'juridico' and c.ativo is distinct from false;
  if v_perfil is null then return jsonb_build_object('ok', false, 'motivo', 'responsável pelo monitoramento não definida ou sem login'); end if;

  select max(n.criado_em) into v_desde from public.notificacoes n
   where n.perfil_id = v_perfil and n.link = '#monitoramento' and n.titulo like 'Monitoramento: %';
  v_desde := coalesce(v_desde, date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');

  with mov as (
    select coalesce(p.cliente_id, e.cliente_id) as cli
      from public.publicacoes p left join public.sync_encontrados e on e.numero = p.numero_processo_digitos
     where p.monitoramento and p.created_at > v_desde and p.providencia is null and not coalesce(p.ignorada, false)
       and coalesce(e.situacao, '') <> 'dispensado'),
  proc as (
    select e.cliente_id as cli from public.sync_encontrados e where e.situacao = 'novo' and e.criado_em > v_desde),
  nomes as (
    select distinct coalesce(nullif(c.nome_fantasia, ''), c.dados ->> 'nome') as nome
      from (select cli from mov union all select cli from proc) x join public.clientes c on c.id = x.cli)
  select (select count(*) from mov), (select count(*) from proc),
         (select string_agg(nome, ', ') from (select nome from nomes where nome is not null order by nome limit 3) z),
         (select count(*) from nomes where nome is not null)
    into v_mov, v_proc, v_cli, v_ncli;

  if v_mov + v_proc > 0 then
    v_tit := 'Monitoramento: ' || concat_ws(' e ',
      case when v_proc = 1 then '1 processo novo' when v_proc > 1 then v_proc || ' processos novos' end,
      case when v_mov = 1 then '1 movimentação nova' when v_mov > 1 then v_mov || ' movimentações novas' end);
    if p_gravar then
      insert into public.notificacoes (perfil_id, titulo, texto, link)
      values (v_perfil, v_tit,
              coalesce('Clientes: ' || v_cli || case when v_ncli > 3 then ' e mais ' || (v_ncli - 3) else '' end || '. ', '')
                || 'Desde ' || to_char(v_desde at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || '.',
              '#monitoramento');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'responsavel', v_nome, 'desde', v_desde, 'movimentacoes', v_mov, 'processos', v_proc, 'titulo', v_tit, 'avisou', (v_mov + v_proc > 0) and p_gravar);
end $$;
revoke all on function public.monitoramento_avisar_responsavel(boolean) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.monitoramento_avisar_responsavel(boolean) to service_role; end if;
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'monitoramento-aviso-np';
    perform cron.schedule('monitoramento-aviso-np', '29 11-22 * * *', 'select public.monitoramento_avisar_responsavel(true)');
  end if;
end $$;

-- ---------- 4. responsável pelo monitoramento ----------
update public.escritorio e set dados = e.dados || jsonb_build_object('monitoramento_id', c.id)
  from (select id from public.colaboradores where ativo and nome ilike 'Natasha%' order by data_admissao nulls last limit 1) c
 where e.id = 'juridico' and nullif(e.dados->>'monitoramento_id', '') is null;

update public.monitoramentos m set responsavel_id = c.id
  from public.escritorio e join public.colaboradores c on c.id::text = nullif(e.dados->>'monitoramento_id', '')
 where e.id = 'juridico' and m.responsavel_id is distinct from c.id;

create or replace function public.fluxo_novo_cliente() returns trigger language plpgsql security definer set search_path = public as $$
declare novo boolean := (tg_op = 'INSERT');
        virou_divida boolean := (tg_op = 'UPDATE' and coalesce(new.tem_divida_atraso,false) and not coalesce(old.tem_divida_atraso,false));
        resp_onb uuid; resp_jur uuid; resp_aco uuid; resp_ctl uuid; nuc_ctl text; resp_mon uuid;
begin
  if not (novo or virou_divida) then return new; end if;
  resp_onb := public.responsavel_padrao('acompanhamento_pj'); resp_jur := public.responsavel_padrao('juridico'); resp_aco := public.responsavel_padrao('acordos');
  -- 0153: o monitoramento tem responsável própria (escritorio('juridico').dados.monitoramento_id); sem ela, segue com o Jurídico
  select c.id into resp_mon from public.escritorio e join public.colaboradores c on c.id::text = nullif(e.dados->>'monitoramento_id', '') where e.id = 'juridico' and c.ativo;
  resp_mon := coalesce(resp_mon, resp_jur);
  if novo then
    insert into public.tarefas (titulo, descricao, cliente_id, responsavel_id, nucleo, prazo, prioridade)
    values ('Onboarding: conferir cadastro, contato principal e boas-vindas (D0)', E'As boas-vindas com o link do formulário não saem sozinhas: envie pelo botão “Enviar boas-vindas”, no cartão Onboarding da aba Acompanhamento do cliente (precisa do WhatsApp no contato principal).\nConfira a ficha, a pasta no Drive e o dossiê (gravações/transcrições do fechamento).', new.id, coalesce(new.responsavel_onboarding_id, resp_onb), 'acompanhamento_pj', current_date + 2, 1),
           ('Onboarding: iniciar auditoria ONB (dossiê, gravações, promessas da venda)', 'Comece antes de o formulário voltar. Ao receber o formulário, o sistema abre a tarefa de conferência; o link da agenda só vai ao cliente depois da entrada confirmada.', new.id, coalesce(new.responsavel_onboarding_id, resp_onb), 'acompanhamento_pj', current_date + 5, 2),
           ('Monitoramento: cadastrar CNPJ/CPFs do cliente e iniciar checagem', 'Preencha a aba Monitoramento do cliente (documentos monitorados, próxima checagem).', new.id, resp_mon, 'juridico', current_date + 3, 2);
    -- 0149: a controladoria acompanha o cadastro do cliente novo e completa o que faltar
    select c.id, c.nucleo into resp_ctl, nuc_ctl
      from public.escritorio e join public.colaboradores c
        on c.id::text = coalesce(nullif(e.dados->>'cadastro_cliente_id', ''), nullif(e.dados->>'conferencia_protocolo_id', ''))
     where e.id = 'juridico' and c.ativo;
    insert into public.tarefas (titulo, descricao, cliente_id, responsavel_id, nucleo, prazo, prioridade)
    values ('Controladoria: acompanhar o cadastro do cliente e completar as informações',
            E'Cliente novo. Confira a ficha e complete o que faltar: dados cadastrais e contatos, contratos, processos e pastas, responsáveis de cada frente.\nAcompanhe até o cadastro ficar completo.',
            new.id, coalesce(resp_ctl, new.responsavel_onboarding_id, resp_onb),
            case when resp_ctl is not null and nuc_ctl in ('juridico','acordos','acompanhamento_pj','pos_vendas','comercial','marketing','administrativo','rh','socios','financeiro') then nuc_ctl else 'acompanhamento_pj' end,
            current_date + 2, 2);
    insert into public.monitoramentos (cliente_id, status, responsavel_id, proxima_checagem)
    values (new.id, 'em_monitoramento', resp_mon, current_date + 3) on conflict (cliente_id) do nothing;
  end if;
  if (novo and coalesce(new.tem_divida_atraso,false)) or virou_divida then
    if not exists (select 1 from public.negociacoes where cliente_id = new.id) then
      insert into public.negociacoes (cliente_id, titulo, etapa, responsavel_id, proximo_passo)
      values (new.id, 'Acompanhamento — '||coalesce(new.nome_fantasia, new.dados->>'nome', new.id), 'iniciar', resp_aco, 'Levantar bancos, valores e situação de cada dívida em atraso');
      insert into public.tarefas (titulo, descricao, cliente_id, responsavel_id, nucleo, prazo, prioridade)
      values ('Acordos: iniciar acompanhamento das dívidas em atraso', 'Cliente marcado com dívida em atraso. Abra uma negociação por banco/contrato.', new.id, resp_aco, 'acordos', current_date + 5, 2);
    end if;
  end if;
  return new;
end $$;

-- conferência final: nenhuma das views mexidas pode ficar sem a trava
do $$
declare faltam text;
begin
  select string_agg(c.relname, ', ') into faltam from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v' and c.relname in ('v_tarefas', 'v_processos', 'v_publicacoes', 'v_publicacoes_resumo', 'v_publicacoes_tempestividade')
     and coalesce(c.reloptions::text, '') not like '%security_invoker=true%';
  if faltam is not null then raise exception 'views sem security_invoker: %', faltam; end if;
end $$;

select 'ok 0153' as resultado, (select count(*) from public.publicacoes where monitoramento) as no_monitoramento,
       (select dados->>'monitoramento_id' from public.escritorio where id = 'juridico') as responsavel_monitoramento;
