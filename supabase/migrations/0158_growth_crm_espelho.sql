-- 0158 — Growth: espelho, só leitura, do CRM comercial externo (11/12/2026, sócia)
-- O escritório deixou o CRM anterior e passou a usar um CRM de terceiro, com API de leitura. Para a análise de Growth (mídia × comercial),
-- a coleta diária (Edge Function chatguru, rota /growth) passa a ler também os negócios e as trocas de etapa do funil comercial e grava aqui.
-- Decisões:
--   · Tabelas PRÓPRIAS do Growth. Nada é gravado em public.leads: lá existem cadências e automações de mensagem, e um espelho não pode dispará-las.
--   · Só leitura no CRM: a chave usada é de leitura; nada é escrito lá.
--   · Dado pessoal mínimo: guarda o telefone (só dígitos) para cruzar com leads/clientes do sistema; não guarda nome, e-mail nem documento.
--     Campos personalizados com cara de dado pessoal são descartados na coleta.
--   · Esta migração só cria o espelho. A tela Growth (v_growth_leads) não muda aqui: o mapa de etapas é definido depois da primeira leitura.
-- Leitura: quem pode ver o Growth. Escrita: só a RPC growth_crm_gravar (service_role). Idempotente. Depende de 0044/0045 (growth, pode_growth) e 0055 (segredos).

-- ---------- funis lidos (com as etapas em ordem) ----------
create table if not exists public.growth_crm_funis (
  id text primary key,
  nome text,
  etapas jsonb not null default '[]'::jsonb,            -- [{id, name, position}]
  atualizado_em timestamptz not null default now()
);

-- ---------- negócios (um por lead no funil) ----------
create table if not exists public.growth_crm_negocios (
  id text primary key,                                   -- id do negócio no CRM
  contato_id text,
  telefone text,                                         -- só dígitos
  funil_id text, funil_nome text,
  etapa_id text, etapa_nome text, etapa_posicao integer,
  valor numeric(14,2),
  status text,                                           -- open | won | lost
  responsavel_id text, responsavel_nome text,
  origem text,
  motivo_perda text,
  meta_lead_id text,
  criado_em timestamptz,
  atualizado_em_crm timestamptz,
  etapa_mudou_em timestamptz,
  ganho_em timestamptz,
  perdido_em timestamptz,
  campos jsonb not null default '{}'::jsonb,             -- campos personalizados (campanha, conjunto, criativo, respostas do formulário)
  coletado_em timestamptz not null default now()
);
create index if not exists growth_crm_negocios_criado_idx on public.growth_crm_negocios (criado_em);
create index if not exists growth_crm_negocios_atualizado_idx on public.growth_crm_negocios (atualizado_em_crm);
create index if not exists growth_crm_negocios_telefone_idx on public.growth_crm_negocios (telefone) where telefone is not null;

-- ---------- trocas de etapa (histórico) ----------
create table if not exists public.growth_crm_etapas (
  id text primary key,                                   -- id da troca no CRM
  negocio_id text not null,
  funil_id text,
  etapa_id text, etapa_nome text, etapa_posicao integer,
  entrou_em timestamptz not null,
  movido_por text,                                       -- nome de quem moveu; nulo = automação, API ou importação
  coletado_em timestamptz not null default now()
);
create index if not exists growth_crm_etapas_negocio_idx on public.growth_crm_etapas (negocio_id, entrou_em);
create index if not exists growth_crm_etapas_entrou_idx on public.growth_crm_etapas (entrou_em);

alter table public.growth_crm_funis enable row level security;
alter table public.growth_crm_negocios enable row level security;
alter table public.growth_crm_etapas enable row level security;
drop policy if exists "growth crm: quem ve growth le" on public.growth_crm_funis;
create policy "growth crm: quem ve growth le" on public.growth_crm_funis for select to authenticated using ((select public.pode_growth()));
drop policy if exists "growth crm: quem ve growth le" on public.growth_crm_negocios;
create policy "growth crm: quem ve growth le" on public.growth_crm_negocios for select to authenticated using ((select public.pode_growth()));
drop policy if exists "growth crm: quem ve growth le" on public.growth_crm_etapas;
create policy "growth crm: quem ve growth le" on public.growth_crm_etapas for select to authenticated using ((select public.pode_growth()));
revoke all on public.growth_crm_funis, public.growth_crm_negocios, public.growth_crm_etapas from anon;
revoke insert, update, delete, truncate on public.growth_crm_funis, public.growth_crm_negocios, public.growth_crm_etapas from authenticated;
grant select on public.growth_crm_funis, public.growth_crm_negocios, public.growth_crm_etapas to authenticated;

-- ---------- gravação (só service_role; chamada pela Edge Function) ----------
create or replace function public.growth_crm_gravar(negocios jsonb default '[]', etapas jsonb default '[]', funil jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n1 int := 0; n2 int := 0;
begin
  if funil is not null and funil->>'id' is not null then
    insert into public.growth_crm_funis (id, nome, etapas, atualizado_em)
    values (funil->>'id', funil->>'nome', coalesce(funil->'etapas', '[]'::jsonb), now())
    on conflict (id) do update set nome = excluded.nome, etapas = excluded.etapas, atualizado_em = now();
  end if;

  insert into public.growth_crm_negocios (id, contato_id, telefone, funil_id, funil_nome, etapa_id, etapa_nome, etapa_posicao, valor, status, responsavel_id, responsavel_nome,
    origem, motivo_perda, meta_lead_id, criado_em, atualizado_em_crm, etapa_mudou_em, ganho_em, perdido_em, campos, coletado_em)
  select r->>'id', r->>'contato_id', nullif(regexp_replace(coalesce(r->>'telefone', ''), '\D', '', 'g'), ''), r->>'funil_id', r->>'funil_nome',
         r->>'etapa_id', r->>'etapa_nome', (r->>'etapa_posicao')::int, (r->>'valor')::numeric, r->>'status', r->>'responsavel_id', r->>'responsavel_nome',
         r->>'origem', left(r->>'motivo_perda', 300), r->>'meta_lead_id', (r->>'criado_em')::timestamptz, (r->>'atualizado_em_crm')::timestamptz,
         (r->>'etapa_mudou_em')::timestamptz, (r->>'ganho_em')::timestamptz, (r->>'perdido_em')::timestamptz,
         case when jsonb_typeof(r->'campos') = 'object' then r->'campos' else '{}'::jsonb end, now()
  from jsonb_array_elements(coalesce(negocios, '[]'::jsonb)) r where r->>'id' is not null
  on conflict (id) do update set contato_id = excluded.contato_id, telefone = excluded.telefone, funil_id = excluded.funil_id, funil_nome = excluded.funil_nome,
    etapa_id = excluded.etapa_id, etapa_nome = excluded.etapa_nome, etapa_posicao = excluded.etapa_posicao, valor = excluded.valor, status = excluded.status,
    responsavel_id = excluded.responsavel_id, responsavel_nome = excluded.responsavel_nome, origem = excluded.origem, motivo_perda = excluded.motivo_perda,
    meta_lead_id = excluded.meta_lead_id, criado_em = excluded.criado_em, atualizado_em_crm = excluded.atualizado_em_crm, etapa_mudou_em = excluded.etapa_mudou_em,
    ganho_em = excluded.ganho_em, perdido_em = excluded.perdido_em, campos = excluded.campos, coletado_em = now();
  get diagnostics n1 = row_count;

  insert into public.growth_crm_etapas (id, negocio_id, funil_id, etapa_id, etapa_nome, etapa_posicao, entrou_em, movido_por, coletado_em)
  select r->>'id', r->>'negocio_id', r->>'funil_id', r->>'etapa_id', r->>'etapa_nome', (r->>'etapa_posicao')::int, (r->>'entrou_em')::timestamptz, r->>'movido_por', now()
  from jsonb_array_elements(coalesce(etapas, '[]'::jsonb)) r where r->>'id' is not null and r->>'negocio_id' is not null and r->>'entrou_em' is not null
  on conflict (id) do update set negocio_id = excluded.negocio_id, funil_id = excluded.funil_id, etapa_id = excluded.etapa_id, etapa_nome = excluded.etapa_nome,
    etapa_posicao = excluded.etapa_posicao, entrou_em = excluded.entrou_em, movido_por = excluded.movido_por, coletado_em = now();
  get diagnostics n2 = row_count;

  return jsonb_build_object('crm_negocios', n1, 'crm_etapas', n2);
end $$;
revoke all on function public.growth_crm_gravar(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.growth_crm_gravar(jsonb, jsonb, jsonb) to service_role;

-- ---------- segredos: libera os nomes CRM_* (CRM_API_URL, CRM_API_KEY, CRM_FUNIL) no Vault ----------
-- A chave é gravada pela sócia, direto no banco:  select public.chatguru_segredo_definir('CRM_API_KEY', '<chave só leitura>');
create or replace function public.chatguru_segredo_definir(nome text, valor text)
returns void language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  if nome !~ '^(CHATGURU_[A-Z_]+|DISCORD_[A-Z_]+|WINDSOR_[A-Z_]+|ANTHROPIC_[A-Z_]+|META_[A-Z_]+|GOOGLE_[A-Z_]+|ASAAS_[A-Z_]+|ZAPSIGN_[A-Z_]+|CRM_[A-Z_]+|PAINEL_URL)$' then raise exception 'Nome de segredo inválido: %', nome; end if;
  select id into sid from vault.secrets where name = nome;
  if sid is null then perform vault.create_secret(valor, nome, 'Integração (Edge Function)');
  else perform vault.update_secret(sid, valor, nome, 'Integração (Edge Function)'); end if;
end $$;
revoke all on function public.chatguru_segredo_definir(text, text) from public, anon, authenticated;
create or replace function public.chatguru_segredos()
returns jsonb language sql security definer set search_path = public, vault as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets where name ~ '^(CHATGURU_[A-Z_]+|DISCORD_[A-Z_]+|WINDSOR_[A-Z_]+|ANTHROPIC_[A-Z_]+|META_[A-Z_]+|GOOGLE_[A-Z_]+|ASAAS_[A-Z_]+|ZAPSIGN_[A-Z_]+|CRM_[A-Z_]+|PAINEL_URL)$'
$$;
revoke all on function public.chatguru_segredos() from public, anon, authenticated;
grant execute on function public.chatguru_segredos() to service_role;

select 'ok 0158' as resultado,
  (select count(*) from public.growth_crm_negocios) as negocios,
  (select count(*) from public.growth_crm_etapas) as etapas;
