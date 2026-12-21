# Etapa 112 — diagnóstico da transição 2026–2027

Revisão normativa: 21/12/2026. Módulo independente do motor de cálculo, API, histórico, PDFs, comparação, faturamento e crédito efetivo. Nenhum resultado é oficial. A entrada por data de registro de 2027 permanece bloqueada para cálculo integral; o diagnóstico exige seleção explícita e oculta o motor legado.

## Cenários de datas
- Registro e liberação em 2026: regime anterior, verificar obrigações da transição em 2026.
- Registro de importação definitiva ordinária em 2026 e liberação em 2027: art. 4, I, Lei 10.865/2004 (fato gerador PIS/Cofins na data do registro); art. 67, I, LC 214/2025 (liberação para CBS/IBS); art. 408, §1–2 (não duplicidade de CBS quando a MESMA situação já gerou PIS/Cofins até 31/12/2026, ressalvadas exceções). IBS não é dispensado por esse artigo: tratamento e montante exigem validação própria. Não calcular zero para IBS.
- Registro e liberação em 2027: análise CBS/IBS na prévia da etapa 111 quando o enquadramento for integral e documentado.
- Venda distinta: data efetiva do fornecimento, não apenas a NF (LC 214, art. 10). Antecipação, regime especial, emissão anterior ao fornecimento, datas inconsistentes ou fatos não confirmados exigem avaliação individual. O art. 408 não isenta a venda distinta em 2027 só porque a mercadoria foi importada em 2026. Sem cálculo de preço, base da venda ou tributos de saída.
- O formato oficial anterior usa apenas a data de registro; o diagnóstico não grava novas datas no histórico nem torna o motor antigo apto à virada. Usuário deve sair do diagnóstico somente para calcular uma operação que caiba no escopo antigo.

## Créditos anteriores
Art. 378: saldos legalmente válidos, escriturados, não utilizados e dentro dos prazos originais. Somente conferência aritmética dos saldos informados. Não estabelece direito, ressarcimento ou compensação efetiva.

## Estoque importado
Art. 381, I e §§1–4, LC 214; Decreto 12.955/2026, arts. 605–613. Escopo estrito: mercadoria nova importada própria para revenda, regime cumulativo em 31/12/2026, sem crédito apurado em razão desse regime, contribuinte CBS regular, inventário/documentação fiscal. Exclui outras hipóteses do art. 381, bens excluídos pelo §1, estoque nacional, industrialização, crédito parcial e regimes especiais. Não se infere regime cumulativo pelo lucro presumido.
- Inventário de abertura em 31/12/2026, segregação importados/nacionais, sem propriedade de terceiros, documentação idônea, registro no Livro de Inventário e guarda mínima de cinco anos. Caso o inventário ainda não tenha ocorrido, trata-se somente de projeção sob essas premissas.
- Crédito = PIS-Importação efetivamente pago + Cofins-Importação efetivamente paga menos adicional do art. 8, §21, Lei 10.865. Apenas montantes atribuíveis ao estoque elegível (não a toda importação histórica). Não aplicar fator de 9,25% a importados.
- Apropriação até 30/06/2027. Utilização em 12 parcelas mensais iguais sucessivas a partir do período seguinte; estimativa em centavos com diferenças residuais de 1 centavo para reconciliar total. Exclusivamente débitos CBS; sem compensação de outros tributos ou ressarcimento. Observar devoluções/estornos, preferência de utilização e prazo de cinco anos (arts. 382–383). Sem combinar com saldo art. 378.

## Fontes oficiais
- https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm
- https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l10.865.htm
- https://legis.senado.gov.br/norma/43106091/publicacao/43105497

## Aceitação
Script stage112: datas, limites, confirmação explícita, valores monetários, adicional, prazo e parcelas; integração Chromium: alternância independente, precedência de validações, saldo, estoque, tela móvel, limpeza de resultados e retorno ao formulário anterior. Testes não substituem homologação fiscal em produção.
