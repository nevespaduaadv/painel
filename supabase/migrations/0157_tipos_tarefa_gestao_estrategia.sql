-- 0157 — tipos de tarefa de gestão e estratégia (11/12/2026, sócia)
-- A lista de tarefas padrão (nova tarefa e "O que foi feito" ao lançar horas) ganha o que a gestão/estratégico do escritório realiza,
-- num grupo próprio: "Gestão e estratégia". Lista aprovada pela sócia em 11/12. Só acrescenta: nome que já existe não é tocado.
-- Natureza ADM2 (administrativo sem repercussão processual direta), para não pesar na prioridade dos prazos. Sem núcleo: vale para todos.
insert into public.tipos_tarefa (nome, fase, nucleo, natureza, ordem) values
  ('Reunião estratégica das sócias','Gestão e estratégia',null,'ADM2',3010),
  ('Reunião de alinhamento com a equipe','Gestão e estratégia',null,'ADM2',3020),
  ('Reunião de liderança (líderes de área)','Gestão e estratégia',null,'ADM2',3030),
  ('Reunião individual com colaborador (1:1)','Gestão e estratégia',null,'ADM2',3040),
  ('Reunião de resultados do mês','Gestão e estratégia',null,'ADM2',3050),
  ('Reunião com consultoria (gestão de pessoas, controladoria)','Gestão e estratégia',null,'ADM2',3060),
  ('Reunião com contabilidade','Gestão e estratégia',null,'ADM2',3070),
  ('Reunião com fornecedor ou prestador','Gestão e estratégia',null,'ADM2',3080),
  ('Planejamento estratégico (anual ou trimestral)','Gestão e estratégia',null,'ADM2',3090),
  ('Definir metas e indicadores','Gestão e estratégia',null,'ADM2',3100),
  ('Acompanhar metas e indicadores','Gestão e estratégia',null,'ADM2',3110),
  ('Planejamento orçamentário','Gestão e estratégia',null,'ADM2',3120),
  ('Analisar resultado financeiro do mês','Gestão e estratégia',null,'ADM2',3130),
  ('Definir precificação e política de honorários','Gestão e estratégia',null,'ADM2',3140),
  ('Avaliar novo negócio ou oportunidade','Gestão e estratégia',null,'ADM2',3150),
  ('Estruturar novo produto ou serviço','Gestão e estratégia',null,'ADM2',3160),
  ('Feedback e avaliação de desempenho','Gestão e estratégia',null,'ADM2',3170),
  ('Treinamento da equipe','Gestão e estratégia',null,'ADM2',3180),
  ('Planejar contratação ou desligamento','Gestão e estratégia',null,'ADM2',3190),
  ('Definir remuneração e comissionamento','Gestão e estratégia',null,'ADM2',3200),
  ('Distribuir demandas da equipe','Gestão e estratégia',null,'ADM2',3210),
  ('Desenhar ou revisar processo interno','Gestão e estratégia',null,'ADM2',3220),
  ('Elaborar política ou norma interna','Gestão e estratégia',null,'ADM2',3230),
  ('Definir e validar melhorias do sistema interno','Gestão e estratégia',null,'ADM2',3240),
  ('Avaliar ferramenta ou fornecedor','Gestão e estratégia',null,'ADM2',3250),
  ('Definir estratégia de caso ou tese','Gestão e estratégia',null,'ADM2',3260),
  ('Revisão estratégica da carteira de processos','Gestão e estratégia',null,'ADM2',3270),
  ('Definir estratégia comercial','Gestão e estratégia',null,'ADM2',3280),
  ('Definir estratégia de marketing e posicionamento','Gestão e estratégia',null,'ADM2',3290),
  ('Relacionamento institucional e networking','Gestão e estratégia',null,'ADM2',3300)
on conflict (nome) do nothing;
comment on column public.tipos_tarefa.fase is 'Agrupamento na lista de escolha (Judicial, Recursal, Execução e cobrança, Negociação, Consultoria, Administrativo, Financeiro e RH, Marketing, Gestão e estratégia, Arquivamento, Geral).';
select 'ok 0157' as resultado, (select count(*) from public.tipos_tarefa where fase = 'Gestão e estratégia') as gestao_e_estrategia;
