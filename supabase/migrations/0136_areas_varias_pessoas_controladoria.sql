-- 0136 · Responsáveis por área, ajustes da sócia (29/11/2026, 21h47). Idempotente.
--   A) Uma área pode ter mais de uma pessoa (Comercial: Júlia e Lucas). As tarefas automáticas revezam entre elas, na ordem
--      escolhida, pulando quem estiver sem login ou sem acesso.
--   B) Área nova "Controladoria" (Maria Eulália).
--   C) Segunda revisão de prazos (0114b) por pessoa, não mais por cargo: revisa quem é responsável pelo Jurídico e, se a
--      administração ligar controladoria_revisa, também quem é responsável pela Controladoria. Sem ninguém: fila da administração,
--      como antes.
-- Formato em escritorio('responsaveis').dados: { "area": "<id>" } ou { "area": ["<id>", "<id>"] }; "_vez": { "area": n } guarda o revezamento.

create or replace function public.area_pessoas(p_area text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select x::uuid from public.escritorio e,
    lateral jsonb_array_elements_text(case jsonb_typeof(e.dados -> p_area) when 'array' then e.dados -> p_area when 'string' then jsonb_build_array(e.dados -> p_area) else '[]'::jsonb end) with ordinality as t(x, i)
   where e.id = 'responsaveis' and x ~ '^[0-9a-f-]{36}$'
   order by i
$$;
revoke all on function public.area_pessoas(text) from public, anon, authenticated;

create or replace function public.responsavel_da_area(p_area text) returns uuid
language plpgsql security definer set search_path = public as $$
declare lista uuid[]; n int; vez int; i int; r uuid; cli boolean := p_area not in ('comercial', 'marketing');
begin
  select array_agg(p) into lista from public.area_pessoas(p_area) p;
  n := coalesce(array_length(lista, 1), 0);
  if n = 0 then return null; end if;
  if n = 1 then return case when public.colaborador_impedimento(lista[1], cli) is null then lista[1] end; end if;
  select coalesce((dados -> '_vez' ->> p_area)::int, 0) into vez from public.escritorio where id = 'responsaveis';
  for i in 0 .. n - 1 loop
    r := lista[((vez + i) % n) + 1];
    if public.colaborador_impedimento(r, cli) is null then
      update public.escritorio set dados = jsonb_set(dados, array['_vez', p_area], to_jsonb((vez + i + 1) % n), true)
       where id = 'responsaveis' and dados ? '_vez';
      update public.escritorio set dados = dados || jsonb_build_object('_vez', jsonb_build_object(p_area, (vez + i + 1) % n))
       where id = 'responsaveis' and not dados ? '_vez';
      return r;
    end if;
  end loop;
  return null;
end $$;
revoke all on function public.responsavel_da_area(text) from public, anon, authenticated;
-- as duas de sempre deixam de ser "stable" (o revezamento grava a vez)
create or replace function public.responsavel_padrao(p_nucleo text) returns uuid
language sql volatile security definer set search_path = public as $$ select public.responsavel_da_area(p_nucleo) $$;
create or replace function public.resp_frente(p_frente text) returns uuid
language sql volatile security definer set search_path = public as $$ select public.responsavel_da_area(public.area_da_frente(p_frente)) $$;

-- definir: lista de pessoas (vazia = ninguém). Confere cada uma.
create or replace function public.responsaveis_area_definir(p_area text, p_colabs uuid[], p_passar boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c uuid; imp text; lista uuid[]; nome_p text; n_t int := 0; n_m int := 0;
begin
  perform public.np_exige_admin();
  if p_area not in ('juridico', 'controladoria', 'acompanhamento_pj', 'acordos', 'comercial', 'financeiro', 'administrativo') then
    raise exception 'Área inválida.' using errcode = '22023'; end if;
  select array_agg(distinct x) into lista from unnest(coalesce(p_colabs, '{}')) x where x is not null;
  lista := coalesce((select array_agg(x order by array_position(p_colabs, x)) from unnest(lista) x), '{}');
  foreach c in array lista loop
    imp := public.colaborador_impedimento(c, p_area not in ('comercial', 'marketing'));
    if imp is not null then
      raise exception '% não pode ser responsável por esta área: %.', (select nome from public.colaboradores where id = c), imp using errcode = '23514'; end if;
  end loop;
  update public.escritorio set dados = case
      when cardinality(lista) = 0 then dados - p_area
      when cardinality(lista) = 1 then dados || jsonb_build_object(p_area, lista[1])
      else dados || jsonb_build_object(p_area, to_jsonb(lista)) end
   where id = 'responsaveis';
  if p_passar and cardinality(lista) > 0 then
    perform set_config('np.motivo_transferencia', 'Responsável da área (' || p_area || ')', true);
    update public.tarefas t set responsavel_id = public.responsavel_da_area(p_area)
     where t.id in (select registro from public.v_esperando_pessoa where tabela = 'tarefas' and area = p_area);
    get diagnostics n_t = row_count;
    if p_area = 'juridico' then
      update public.monitoramentos m set responsavel_id = public.responsavel_da_area('juridico') where m.id in (select registro from public.v_esperando_pessoa where tabela = 'monitoramentos');
      get diagnostics n_m = row_count;
    end if;
  end if;
  return jsonb_build_object('tarefas', n_t, 'monitoramentos', n_m);
end $$;
revoke all on function public.responsaveis_area_definir(text, uuid[], boolean) from public, anon;
grant execute on function public.responsaveis_area_definir(text, uuid[], boolean) to authenticated;
-- a versão de uma pessoa (0135) continua funcionando
create or replace function public.responsavel_area_definir(p_area text, p_colab uuid, p_passar boolean default false) returns jsonb
language sql security definer set search_path = public as $$
  select public.responsaveis_area_definir(p_area, case when p_colab is null then '{}'::uuid[] else array[p_colab] end, p_passar)
$$;

-- C) segunda revisão de prazos por pessoa
create or replace function public.revisores_por_area() returns setof uuid
language sql stable security definer set search_path = public as $$
  select co.perfil_id from public.colaboradores co
   where co.perfil_id is not null and coalesce(co.ativo, true)
     and (co.id in (select public.area_pessoas('juridico'))
          or (coalesce(((select config from public.integracoes where id = 'sync') ->> 'controladoria_revisa')::boolean, false)
              and co.id in (select public.area_pessoas('controladoria'))))
$$;
revoke all on function public.revisores_por_area() from public, anon, authenticated;

create or replace function public.prazo_revisores_definidos(p_exceto uuid default null) returns integer language plpgsql stable security definer set search_path = public as $$
declare n integer := 0; c integer := 0; cfg jsonb;
begin
  select config into cfg from public.integracoes where id = 'sync';
  select count(*) into n from jsonb_array_elements_text(coalesce(cfg -> 'revisores_prazo', '[]'::jsonb)) x join public.perfis pf on pf.id::text = x
   where pf.papel in ('admin', 'colaborador') and pf.id is distinct from p_exceto;
  select count(distinct r) into c from public.revisores_por_area() r where r is distinct from p_exceto;
  return n + c;
end $$;

create or replace function public.prazo_revisor() returns boolean language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb;
begin
  if auth.uid() is null or not public.sou_equipe() then return false; end if;
  select config into cfg from public.integracoes where id = 'sync';
  if coalesce(cfg -> 'revisores_prazo', '[]'::jsonb) ? auth.uid()::text then return true; end if;
  if auth.uid() in (select public.revisores_por_area()) then return true; end if;
  -- fila administrativa: sem nenhum revisor definido, a administração revisa
  return public.sou_admin() and public.prazo_revisores_definidos() = 0;
end $$;

select 'ok 0136' as resultado;

-- PARA DESFAZER: reaplicar responsavel_da_area/responsavel_padrao/resp_frente/responsavel_area_definir da 0135 e
-- prazo_revisores_definidos/prazo_revisor da 0114b; drop function public.responsaveis_area_definir(text, uuid[], boolean),
-- public.revisores_por_area(), public.area_pessoas(text).
