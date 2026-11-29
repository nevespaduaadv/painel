-- 0135 · Distribuição por pessoa, sem cargos (pedido da sócia, 29/11/2026: "parar de atrelar a cargos e atrelar apenas às pessoas").
--   Antes (0113): cada tarefa automática ia para o ocupante do cargo do núcleo; como os 9 cargos estavam vagos, tudo caía na
--   "Distribuição pendente" do cargo, sem pessoa.
--   Agora: cada área tem uma pessoa responsável, escolhida pela administradora em Equipe e gestão › Responsáveis por área.
--   As tarefas automáticas da área vão direto para ela. Área sem pessoa escolhida: a tarefa nasce sem responsável e aparece
--   na mesma tela, em "Esperando pessoa".
--   Os cargos ficam inativos (nada é apagado: cargos, ocupações e histórico continuam no banco; dá para voltar).
--   A trava de acesso continua: quem recebe precisa ter login e, nas tarefas de cliente, acesso a Clientes.
--   O campo "cargo" da ficha (título da função) não muda: é só descrição da pessoa.
-- Idempotente.

insert into public.escritorio (id, dados) values ('responsaveis', '{}'::jsonb) on conflict (id) do nothing;

-- áreas que recebem tarefas automáticas e a frente correspondente
create or replace function public.area_da_frente(p_frente text) returns text language sql immutable as $$
  select case p_frente when 'juridico' then 'juridico' when 'estrategico' then 'acompanhamento_pj' when 'negocial' then 'acordos' end
$$;

create or replace function public.responsavel_da_area(p_area text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare r uuid;
begin
  begin r := nullif((select dados ->> p_area from public.escritorio where id = 'responsaveis'), '')::uuid; exception when others then r := null; end;
  if r is null then return null; end if;
  if public.colaborador_impedimento(r, p_area not in ('comercial', 'marketing')) is not null then return null; end if;
  return r;
end $$;
revoke all on function public.responsavel_da_area(text) from public, anon, authenticated;

-- mesmas assinaturas de antes: todas as automações continuam chamando estas duas
create or replace function public.responsavel_padrao(p_nucleo text) returns uuid
language sql stable security definer set search_path = public as $$ select public.responsavel_da_area(p_nucleo) $$;
create or replace function public.resp_frente(p_frente text) returns uuid
language sql stable security definer set search_path = public as $$ select public.responsavel_da_area(public.area_da_frente(p_frente)) $$;

-- cargos inativos: a trava deixa de mandar para a fila do cargo (sem pessoa elegível, a tarefa fica sem responsável)
update public.cargos set ativo = false, updated_at = now() where ativo;

-- análises de publicação que tinham ido para a fila do cargo voltam a ficar sem responsável, como as demais
-- (as sócias decidiram: a análise é feita pela aba Publicações, sem responsável)
select set_config('np.motivo_transferencia', 'Fim da distribuição por cargo: análise de publicação fica sem responsável', true);
update public.tarefas t set responsavel_id = null
  from public.colaboradores c
 where c.id = t.responsavel_id and c.fila_cargo_id is not null and t.status in ('aberta', 'em_andamento')
   and coalesce(t.titulo, '') ~* '^analisar( [0-9]+)? publica';

-- o que está esperando pessoa: sem responsável, ou parado na fila de um cargo antigo. "Analisar publicação" não entra:
-- é tratada na aba Publicações, sem responsável, por decisão das sócias.
create or replace view public.v_esperando_pessoa with (security_invoker = true) as
select 'tarefas'::text as tabela, t.id as registro, t.titulo, t.cliente_id, t.prazo, coalesce(t.nucleo, g.nucleo) as area,
       (c.fila_cargo_id is not null) as na_fila_antiga, t.created_at
  from public.tarefas t left join public.colaboradores c on c.id = t.responsavel_id left join public.cargos g on g.id = coalesce(t.cargo_id, c.fila_cargo_id)
 where t.status in ('aberta', 'em_andamento') and (t.responsavel_id is null or c.fila_cargo_id is not null)
   and coalesce(t.titulo, '') !~* '^analisar( [0-9]+)? publica'
union all
select 'monitoramentos', m.id, 'Monitoramento do cliente', m.cliente_id, m.proxima_checagem, 'juridico', (c.fila_cargo_id is not null), m.created_at
  from public.monitoramentos m left join public.colaboradores c on c.id = m.responsavel_id
 where m.responsavel_id is null or c.fila_cargo_id is not null;
grant select on public.v_esperando_pessoa to authenticated;

-- a administradora escolhe a pessoa da área e, se quiser, passa para ela o que está esperando nessa área
create or replace function public.responsavel_area_definir(p_area text, p_colab uuid, p_passar boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare imp text; nome_p text; n_t int := 0; n_m int := 0;
begin
  perform public.np_exige_admin();
  if p_area not in ('juridico', 'acompanhamento_pj', 'acordos', 'comercial', 'financeiro', 'administrativo') then
    raise exception 'Área inválida.' using errcode = '22023'; end if;
  if p_colab is not null then
    imp := public.colaborador_impedimento(p_colab, p_area not in ('comercial', 'marketing'));
    if imp is not null then
      raise exception '% não pode ser responsável por esta área: %.', (select nome from public.colaboradores where id = p_colab), imp using errcode = '23514'; end if;
  end if;
  update public.escritorio set dados = case when p_colab is null then dados - p_area else dados || jsonb_build_object(p_area, p_colab) end where id = 'responsaveis';
  if p_passar and p_colab is not null then
    select nome into nome_p from public.colaboradores where id = p_colab;
    perform set_config('np.motivo_transferencia', 'Responsável da área (' || p_area || '): ' || nome_p, true);
    update public.tarefas t set responsavel_id = p_colab
     where t.id in (select registro from public.v_esperando_pessoa where tabela = 'tarefas' and area = p_area);
    get diagnostics n_t = row_count;
    if p_area = 'juridico' then
      update public.monitoramentos m set responsavel_id = p_colab where m.id in (select registro from public.v_esperando_pessoa where tabela = 'monitoramentos');
      get diagnostics n_m = row_count;
    end if;
  end if;
  return jsonb_build_object('tarefas', n_t, 'monitoramentos', n_m);
end $$;
revoke all on function public.responsavel_area_definir(text, uuid, boolean) from public, anon;
grant execute on function public.responsavel_area_definir(text, uuid, boolean) to authenticated;

select 'ok 0135' as resultado;

-- PARA DESFAZER (volta à distribuição por cargo da 0113)
-- update public.cargos set ativo = true where codigo in ('responsavel_juridico','operador_juridico','controladoria_juridica','responsavel_acompanhamento_pj',
--   'responsavel_acordos','responsavel_comercial','responsavel_marketing','responsavel_financeiro','responsavel_administrativo');
-- reaplicar responsavel_padrao e resp_frente da 0113; drop function public.responsavel_area_definir(text, uuid, boolean);
-- drop view public.v_esperando_pessoa; drop function public.responsavel_da_area(text); drop function public.area_da_frente(text);
