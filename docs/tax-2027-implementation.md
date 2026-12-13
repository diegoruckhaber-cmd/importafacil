# Implementação da transição tributária 2027 — etapa 1

Data de referência: 13/12/2026. A trava de publicação do simulador V2 continua ativa.

## Regras verificadas
- Resolução do Senado 61/2026, art. 1º: referência CBS 10,5% para 2027.
- LC 214/2025 arts. 344 e 347: alíquota-padrão CBS 10,4%; IBS estadual e municipal 0,05% cada, em 2027. Não extrapolar CBS de 2027 para 2028.
- Arts. 67–71: fato gerador na liberação conforme hipótese legal; câmbio aduaneiro; base de importação inclui VA, II, IS, Siscomex, AFRMM, CIDE, defesa comercial e demais exações elegíveis. Exclui IPI, ICMS e ISS.
- Arts. 47 e 78: créditos IBS/CBS segregados e condicionados ao regime regular, efetivo pagamento e documentação, respeitadas vedações. Não inferir regime IBS/CBS a partir de Lucro Real/Presumido/Simples; uso empresarial não equivale a consumo pessoal.

Fontes: https://legis.senado.gov.br/norma/44612226/publicacao/44616287 ; https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm ; https://normas.leg.br/?urn=urn%3Alex%3Abr%3Afederal%3Alei.complementar%3A2025-01-16%3B214%21art78 .

## Entregue
Componente isolado para importação de bens materiais em tratamento-padrão previamente confirmado. Entradas monetárias em centavos e arredondamento separado por componente; não infere NCM nem aceita tratamentos especiais ou valores faltantes. Crédito potencial somente mediante evidências explícitas de elegibilidade, regime e pagamento. Sem mudança nas fórmulas homologadas de 2026.

## Gates para integração e lançamento
1. Catálogo oficial NCM/CST/classificação tributária IBS/CBS e reduções, alíquota zero, suspensão e regimes específicos.
2. IPI residual ZFM e Imposto Seletivo: fonte vigente, base, alíquota e incidência por mercadoria; nunca assumir zero por ausência.
3. Revisão do ICMS-importação e TTD por UF, interação com novos tributos e defesa comercial, despesas aduaneiras, regime de importação e data do fato gerador.
4. Integrar alocação por item e totalização sem dupla contagem; preservar históricos e versões.
5. Modelar opção IBS/CBS regular do Simples e créditos empresariais (incluindo bens de capital) sem prometer apropriação automática.
6. Atualizar API, interface, histórico, comparador e PDF com linhas CBS, IBS, IS, fundamentos e premissas.
7. Testar cenários simples, n-Butanol + automóvel, benefícios, exceções, fronteiras 2026/2027 e resultados independentes; retirar bloqueio apenas quando escopo homologado.

A aprovação dos testes deste componente não autoriza o cálculo integral de uma operação 2027.
