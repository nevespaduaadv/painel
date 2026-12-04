-- 0145 — Peças de 15 dias passam a ter revisão (04/12/2026, sócia)
-- Até aqui só os recursos tinham a etapa de revisão. A sócia definiu que as peças de 15 dias também passam pela revisão
-- (quem responde pela revisão de peças: escritorio('juridico').dados.revisao_pecas_id).
-- Com revisão, a cadeia usa as mesmas distâncias dos recursos (dias úteis antes do prazo legal; a tela aplica a meta de protocolo
-- D-5 da regra do escritório): confeccionar e enviar D-10, revisar D-9, ajustar D-8, confirmar D-7, protocolar D-5, conferir D-2.
-- Ficam sem revisão: os prazos de até 10 dias, "Recolhimento de custas" e "Pagamento voluntário" (não são peças),
-- "Iniciar cumprimento de sentença" e "Outro prazo processual" (aguardam definição).
-- Só vale para cadeias abertas daqui em diante. Idempotente.

update public.workflows_prazo
   set revisao = true, confeccionar_offset = -8, protocolar_offset = -3, conferir_offset = -2, updated_at = now()
 where codigo in ('contestacao', 'replica', 'contrarrazoes', 'embargos_execucao', 'embargos_monitoria', 'manifestacao',
                  'cumprimento', 'provas', 'emenda', 'alegacoes_finais', 'laudo', 'pre_executividade')
   and not revisao;

select 'ok 0145' as resultado, (select count(*) from public.workflows_prazo where revisao) as com_revisao,
       (select count(*) from public.workflows_prazo where dias_legais >= 13 and not revisao) as quinze_dias_sem_revisao;
