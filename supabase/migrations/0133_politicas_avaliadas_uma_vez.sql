-- 0133 · Desempenho das regras de acesso (29/11/2026). Mesmo comportamento, mais rápido. Idempotente.
-- Achado: Financeiro › Cobranças e retornos mostrava "Nenhum cliente vencido" porque a consulta v_regua_cobranca passava do
-- tempo-limite (20,8 s). Desde a 0129, a regra das cobranças chama pode_financeiro() para cada linha de cada subconsulta
-- (cerca de 3 milhões de chamadas). Envolvendo as funções sem argumento num "select", o banco calcula uma vez por consulta.
-- Vale para todas as regras que usam pode_financeiro(), sou_equipe(), sou_admin(), sou_robo() e meu_cliente(): todas dependem
-- só de quem está logado, então o resultado é o mesmo.
do $$
declare p record; q text; c text; pat text := '(?<!select )(?<!\.)\m(pode_financeiro|sou_equipe|sou_admin|sou_robo|meu_cliente)\(\)';
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies
           where schemaname = 'public' and (coalesce(qual, '') ~* pat or coalesce(with_check, '') ~* pat) loop
    q := case when p.qual is null then null else regexp_replace(p.qual, pat, '(select public.\1())', 'gi') end;
    c := case when p.with_check is null then null else regexp_replace(p.with_check, pat, '(select public.\1())', 'gi') end;
    if q is not null and c is not null then
      execute format('alter policy %I on %I.%I using (%s) with check (%s)', p.policyname, p.schemaname, p.tablename, q, c);
    elsif q is not null then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, q);
    else
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, c);
    end if;
  end loop;
end $$;

select 'ok 0133' as resultado;
-- Para desfazer: não há necessidade (mesma regra); se preciso, reaplicar as políticas das migrações de origem.
