# Reforma tributária 2027 — etapa 111
Revisão normativa: **21/12/2026**. Escopo: bens materiais, importação definitiva regular, item com tributação integral de CBS e IBS (cClassTrib 000001); registro e liberação ocorridos em 2027. Prévia aritmética, não homologação oficial da importação. O motor V2, cálculo oficial, histórico, comparador e PDF permanecem protegidos para 2027.

## Matriz normativa
| Tema | Regra e fonte | Decisão |
| --- | --- | --- |
| CBS | Resolução do Senado 61/2026, art. 1, fixa 10,5%; LC 214/2025, art. 347, reduz 0,1 ponto percentual para 2027–2028 (exceção de combustíveis). | Prévia 2027: 10,4% apenas tributação integral confirmada. Nem 10,5% nem 11,3% (cálculo anterior do TCU) são a alíquota-padrão efetiva desse escopo. |
| IBS | LC 214, art. 344, 0,05% estadual e 0,05% municipal em 2027–2028; art. 71, destino conforme art. 68. | Calcular separadamente, sem presumir benefícios. Não extrapolar a 2028, cuja CBS de referência depende de novo ato. |
| Base na importação | LC 214, art. 69 I–IX: valor aduaneiro + II + IS + Siscomex + AFRMM + Cide + antidumping + direitos compensatórios + salvaguardas + demais impostos, taxas, contribuições e direitos incidentes até a liberação. §2 exclui IPI, ICMS e ISS; art. 70: câmbio do II. | Valores em reais por item, informados explicitamente, sem despesas operacionais genéricas, dupla contagem de frete ou base por dentro. Sem alíquotas presumidas de II/IS/encargos. Prévia do valor de CBS/IBS, não total tributário. |
| Momento de apuração | LC 214, art. 67, I: liberação no despacho para consumo; art. 76: pagamento até a entrega, inclusive antes da liberação. Lei 10.865/2004, art. 4, I: registro da declaração para cálculo das contribuições antigas. | Datas distintas; restringir a prévia a ambas em 2027. Não equiparar ao faturamento. |
| Transição | LC 214, art. 408, §1, redação LC 227/2026; Decreto 12.955/2026, art. 616: mesma situação com fato gerador de PIS/Cofins até 31/12/2026 e CBS a partir de 2027 conserva as contribuições antigas, não exige CBS; §2 contém exceção dos regimes opcionais. | Etapa 112: matriz registro/liberação/faturamento e confirmação do fato gerador, IBS e créditos; não somar CBS e PIS/Cofins automaticamente. A venda em 2027 constitui fato distinto que exige sua própria avaliação (incluindo o momento de fornecimento). |
| Créditos | LC 214, arts. 47–56 e 78: regime regular e valores efetivamente pagos, condições e vedações; art. 378–381: saldos anteriores e estoque de transição. | Nunca usar regra antiga de crédito baseada apenas no Lucro Real/Presumido/Simples. Não exibir crédito estimado nem custo líquido no módulo preliminar. |
| IPI | ADCT 126, III, a; LC 214, art. 454; consulta pública RFB de 08/12, encerrada em 14/12, listas preliminares sem efeitos jurídicos. | Busca de fonte definitiva para 2027 pendente nesta revisão. Não zerar todo IPI nem reutilizar TIPI 2026. |
| IS | LC 214, arts. 409 e seguintes; MP 1.399/2026, vigência de efeitos prevista para 02/02/2027, em tramitação no Congresso nesta revisão. | Não inferir incidência, alíquota ou datas definitivas. Valor informado pelo usuário com confirmação; nenhuma automação por NCM. |
| ICMS | LC 87/1996, art. 13, V e §1; Receita Estadual RS, FAQ da importação, orienta incorporar IBS/CBS/IS quando incidentes e calcular ICMS por dentro. | Verificar legislação e tratamento por UF, benefícios, bases, despesas aduaneiras e TTDs. Sem estimar automaticamente ICMS 2027. |
| TTCE | Notícia Siscomex Importação 100/2026: fundamentos legais escolhidos definem CST/cClassTrib no item da Duimp; código 000001 identifica tributação integral. | Usuário confirma enquadramento; código não é inferido por NCM. Reconciliar resultados com o tratamento oficial em 2027 antes da homologação. |

## Fontes oficiais
- LC 214/2025 compilada (inclui LC 227/2026): https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm
- Resolução Senado 61/2026: https://legis.senado.leg.br/norma/44612226/publicacao/44616287
- Receita/Fazenda, cartilha CBS dezembro 2026: https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/dezembro/cartilha-da-receita-federal-tira-duvidas-sobre-a-cbs-e-desmonta-boatos-sobre-a-reforma-tributaria
- Decreto 12.955/2026 (Regulamento CBS): https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d12955.htm
- Resolução CGIBS 6/2026 e alterações: https://cgibs.gov.br/regulamentos
- Lei 10.865/2004: https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865compilado.htm
- Consulta IPI: https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/dezembro/receita-federal-abre-consulta-publica-sobre-produtos-da-zona-franca-de-manaus-e-aliquotas-do-ipi-a-partir-de-2027/
- MP 1.399/2026: https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/mpv/mpv1399.htm
- Congresso, tramitação MPs: https://www.congressonacional.leg.br/pt/materias/medidas-provisorias/-/mpv/
- Receita RS FAQ: https://atendimento.receita.rs.gov.br/perguntas-frequentes
- Classificação: https://dfe-portal.svrs.rs.gov.br/Cff/ClassificacaoTributaria
- Notícia Siscomex 100/2026: https://www.gov.br/siscomex/pt-br/noticias/noticias-siscomex-importacao/Comunicados/importacao-no-2026-100

## Critérios para desbloqueio do cálculo integral
1. Auditar transição, pagamentos e situações de virada de exercício; separar data de registro, liberação e fato gerador da venda.
2. Versionar tabelas por NCM, fundamentos legais, regimes diferenciados e específicos, II/TTD, IPI definitivo, IS e validade temporal; evidência TTCE.
3. Calcular ICMS e créditos de acordo com as regras 2027, não reaproveitar percentuais ou perfis de crédito de 2026.
4. Reconciliar casos com valores oficiais do Siscomex e regras estaduais por item, incluindo rateio e arredondamento.
5. Só então autorizar cálculo integral oficial, salvamento, histórico, comparador e PDF 2027; manter versionamento de estudos legados.

Caso sintético da etapa 111: VA R$100.000, II R$14.000, Siscomex R$200 e AFRMM R$800, demais componentes confirmados em zero. Base R$115.000, CBS R$11.960, IBS estadual R$57,50, IBS municipal R$57,50, total CBS/IBS R$12.075. Não é custo completo da importação.
