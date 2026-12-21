# Etapa 107 — Monitoramento operacional ImportaFácil

## Como investigar

1. Abrir o [projeto de produção na Vercel](https://vercel.com/projetovendas/importafacil). Logs > Runtime Logs; selecionar Production e intervalo próximo à falha. Retenção e agregações dependem do plano existente.
2. Pedir a referência de atendimento exibida na tela e pesquisar o UUID exato (campo `traceId`). O cabeçalho `x-importafacil-trace-id` é gerado pelo servidor, independente da sessão, usuário, registro ou chave de idempotência. Cada tentativa tem uma referência única. Se o navegador perdeu a conexão sem receber a resposta, pode não haver referência disponível na tela.
3. Ler evento, status/outcome, `httpStatus`, duração, código de razão e commit de implantação. Não solicitar senha, token, documento, dados fiscais ou comerciais para investigar.
4. Verificar [saúde básica do runtime](https://importafacil-gamma.vercel.app/api/health) e estado da implantação. O endpoint não é uma prova de disponibilidade do Supabase ou Stripe. Correlacionar falhas desses serviços com os eventos de operação.
5. Em salvamento com timeout, verificar o histórico antes de repetir; o cliente mantém a chave de idempotência para uma nova tentativa da mesma operação. Nunca reprocessar cobrança/webhook em produção só para diagnóstico.

## Eventos

| Evento | Motivo e tratamento |
| --- | --- |
| simulation_v2.completed | cálculo normal/alerta; requires_input, blocked, unsupported e contrato inválido são avisos, não indisponibilidade técnica |
| simulation_v2.failed | exceção do motor; erro de execução, sem conteúdo ou mensagem bruta |
| simulation.snapshot | sucesso/duplicate; quota/entrada inválida/conflito são rejeições; falha de autenticação, indisponibilidade de persistência, resposta inválida e timeout são códigos distintos |
| simulation.history | consulta autenticada e paginada, mesma política de proprietário e contagem oficial; quota_count_unavailable é degradação (contagem nula, nunca inventada) |
| billing.subscription | consulta de assinatura; rejeição de sessão e falha de dependência distinguidas |
| billing.checkout / billing.portal / billing.webhook / beta.feedback | eventos operacionais já existentes; checkout e webhook usam classes de diagnóstico, não mensagens brutas do provedor |

## Balizas para revisão (não são alertas automáticos configurados)

- Erros técnicos repetidos (3 ou mais eventos em 15 min): investigar a rota e o commit.
- Latência de cálculo p95 acima de 5 s em uma amostra de pelo menos 20 tentativas: investigar desempenho e dependências.
- Persistência: qualquer aumento de timeout/503/502 ou conflito recorrente; conferir idempotência antes de correção.
- Não misturar rejeições normais de plano, bloqueios tributários ou origem pendente com incidentes de infraestrutura.
- Verificar logs e disponibilidade com a retenção atual. Sem compra de observabilidade, armazenamento adicional, novos serviços de alertas ou mudança nas credenciais. Não há alerta externo automático configurado nesta etapa.

## Proteção dos dados

Eventos contêm identificador aleatório de tentativa, estado do motor, UF válida, contagem de itens, códigos técnicos, versão e duração. Não incluem identificador de usuário, NCM, descrição, exportador, valores, chave de idempotência, corpo, token, senha, conteúdo de feedback nem mensagem de exceção. Registros históricos não são alterados. A UI mantém as mensagens de negócio pertinentes ao solicitante, com referência técnica apenas quando o servidor a retornou.
