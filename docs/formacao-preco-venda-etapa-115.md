# Etapa 115 — Prévia comercial 2027 com alíquotas confirmadas e comparação 2026

Revisão em 22/12/2026. Extensão da etapa 113, independente do cálculo oficial, PDF e histórico. Não altera o motor da importação, os documentos salvos, a aplicação de TTD ou outros benefícios, a tabela Siscomex da etapa 114 ou a trava oficial de 2027. Sem migração de dados.

## Duas formas de informar a saída

- Montantes externos validados (modo existente, preservado).
- Aritmética por alíquotas explicitamente informadas pelo usuário. Somente venda ordinária de mercadoria, entre contribuintes para revenda/industrialização, IPI fora da base ICMS, sem ST, DIFAL, FCP, IS, benefícios/isenções específicas ou regimes especiais na saída. Exige origem/destino, referência fiscal informada, alíquotas, confirmação B2B e seleção explícita do tratamento de CBS/IBS na base ICMS. Não há consulta automática de alíquota estadual, interestadual, TIPI, cClassTrib ou decisão jurídica. Zero é aceito somente com confirmação; IPI 2027 não é inferido da alíquota 2026. Casos fora do escopo devem permanecer no modo manual e ser analisados externamente.

Com base comercial B sem ICMS, IPI, CBS e IBS (custo econômico + diferença comercial mantendo a margem indicada):
- CBS = B × 10,4%; IBS estadual e municipal = B × 0,05% cada, conforme escopo integral de 2027 da etapa 113.
- Especificamente para alíquotas validadas, T = CBS + IBS se a hipótese confirmada inclui os novos tributos no ICMS, ou zero se exclui.
- Base ICMS = (B + T)/(1 - alíquota ICMS); ICMS = base ICMS − (B + T).
- Preço da mercadoria = B + ICMS; base do IPI = preço da mercadoria (sem próprios IPI/CBS/IBS). IPI = preço × alíquota validada.
- Total estimado = B + ICMS + IPI + CBS + IBS. Tributos e bases em centavos, com arredondamento meio para cima, e sem dupla contagem. Valor do ICMS não equivale necessariamente a recolhimento efetivo sob incentivo/compensação. Nenhum crédito do comprador ou saldo a recolher inferido.

A LC 87/1996, art. 13, regula ICMS por dentro e a exclusão de IPI nos casos previstos; o RIPI art. 190, I, b disciplina a saída da mercadoria estrangeira do estabelecimento equiparado. A PGFN 3207/2026/MF exclui CBS/IBS da base IPI, não decide ICMS. A RC 32505/2025 da Sefaz-SP considera inclusão de CBS/IBS quando exigíveis e exclusão em 2026; não universalizar. O usuário deve validar o tratamento aplicável à própria jurisdição e operação, ainda que deseje simular hipótese alternativa. Referência informada não é validação documental do sistema.

## Comparação isolada de 2026

Opcional; mesma base comercial líquida (mesmo custo econômico e margem) e lote hipotético. Não infere custo/tributos/créditos de importação de 2026 ou 2027 nem pressupõe que venda ocorreu antes da liberação. Exige data de referência de 2026, quatro alíquotas independentes e confirmação de operação B2B ordinária, exclusão de IPI da base ICMS, exclusão do ICMS destacado e do IPI da base PIS/Cofins e dispensa do recolhimento de IBS/CBS no ano-teste, condicionada ao art. 348 da LC 214/2025. Não contempla recolhimento efetivo no ano de teste/compensação, Simples, monofásico ou regimes especiais.

Base PIS/Cofins = B / (1 − alíquota PIS − alíquota Cofins). PIS e Cofins calculados separadamente e reconciliados ao centavo. Preço de mercadoria = base PIS/Cofins / (1 − ICMS). ICMS = preço − base PIS/Cofins. IPI = preço × alíquota IPI. Total = preço + IPI. Diferença = total 2027 − total 2026; percentual sobre o total de 2026. A aplicação de alíquotas adequadas é condição, não conclusão fiscal do aplicativo.

Limites técnicos: ICMS 0–<100%; IPI 0–100%; PIS+Cofins <50%; valores/base individual de até R$ 10 bilhões. Outras hipóteses exigem cálculo manual. Alteração de premissas invalida confirmação e resultado pertinente. Não caracteriza lucro líquido, crédito efetivo/recolhimento, NF-e, obrigação acessória ou escrituração.

## Fontes
- LC 214/2025 compilada, arts. 12, 343–348: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm
- Resolução Senado 61/2026: https://legis.senado.leg.br/norma/44612226/publicacao/44616287
- LC 87/1996 art. 13: https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp87.htm
- RIPI art. 190: https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2010/decreto/d7212.htm
- PGFN Parecer 3207/2026/MF: https://www.gov.br/pgfn/pt-br/cidadania-tributaria/por-tipo-de-ato/pareceres-pgfn-cat-1/pareceres-pgfn-2026
- Sefaz-SP RC 32505/2025: https://legislacao.fazenda.sp.gov.br/Paginas/RC32505_2025.aspx
- Tema STF 69 (PGFN): https://www.gov.br/pgfn/pt-br/cidadania-tributaria/por-assunto/pis-cofins-2/icms-e-tributos-na-base-de-calculo-pis-cofins-1
- DL 1.598/1977, art. 12 §4º (tributos destacados): https://www.planalto.gov.br/ccivil_03/decreto-lei/del1598compilado.htm
- Comunicado conjunto RFB/CGIBS 2026: https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2025/dezembro/comunicado-conjunto

## Testes
Regressão dedicada: valores esperados de ICMS/IPI/CBS/IBS, duas hipóteses de base ICMS, comparação de preço com alíquotas hipotéticas independentes, 1.001 reconciliações de centavo, entradas inválidas e modo monetário legado. Jornada Chromium: seleção expressa, bloqueio sem tratamento, confirmação após edição, resultado comparativo, viewport móvel e retorno ao simulador. Sem operações reais.
