-- 0156 — Quem gere as horas também mantém as tabelas de valor por hora (decisão da sócia, 09/12/2026)
--
-- A sócia confirmou que a controller (acesso "horas_gestao") deve ter, em Horas, o mesmo que as sócias: valores por hora,
-- honorário e relatórios com valores. A leitura de ts_tabelas_hora já era de toda a equipe; aqui só a escrita deixa de ser
-- exclusiva das administradoras e passa a quem gere as horas (administradoras ou acesso horas_gestao).
drop policy if exists ts_tab_adm on public.ts_tabelas_hora;
create policy ts_tab_adm on public.ts_tabelas_hora for all
  using ((select public.gere_horas())) with check ((select public.gere_horas()));
