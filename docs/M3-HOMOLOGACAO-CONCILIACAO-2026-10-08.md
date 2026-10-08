# M3 — Conciliação de dados e condições para homologação (08/10/2026)

**Conclusão técnica:** ainda **não homologado**; existem dados históricos inconsistentes e não há banco de homologação separado.

## Verificações não destrutivas realizadas

- Banco Supabase principal: `ugbmbvqcvthgboucqtcz`; **nenhuma branch de banco disponível** nesta verificação.
- Contratos: 135 itens importados, 17 com quantidade contratual zero; quantidade nunca negativa nos itens checados.
- Estoque: 162 itens, 9 com saldo físico negativo, sendo `INV-047` (Máscara PFF2) com -11 o menor; 24 itens com unidade vazia.
- Interseção por nome exato entre itens contratuais e estoque: 12/135; interseção com nome **e** unidade: 10/135. Isto não prova que os itens encontrados sejam correspondências comerciais válidas; revisão humana do mapeamento será necessária.
- Solicitações: 3 registros históricos, 5 linhas de itens e status/projeto alinhados ao JSON, conforme consulta somente leitura.
- Apenas um projeto Supabase existente nesta conta. Criar branch de banco exige cotação e confirmação de eventuais custos antes da ação.

## Correções de segurança preparadas na branch GitHub
1. Validação de justificativa e identidade contratual também na rotina SQL, não só na interface.
2. Reconhecimento de entrega repetida antes da checagem de status final.
3. Proibição de confirmar entrega de item de estoque sem unidade válida ou com unidade divergente.
4. Status da produção mantido intocado; o fluxo legado permanece bloqueado exclusivamente na prévia de desenvolvimento.

## Pendências para liberação
- Criar ambiente de homologação isolado após consentimento sobre custos.
- Aplicar e testar as 4 migrações, incluindo casos de concorrência, falhas, RLS e idempotência.
- Conciliação de saldos negativos com inventário físico e responsável (sem substituição artificial de saldos).
- Vincular explicitamente os itens de contrato aos registros do estoque; não fazer correspondência automática por nome.
- Conectar os controles de aprovação/exceção/entrega às RPCs, remover bloqueio de prévia após homologação, testar SC/OC/financeiro e fluxo completo do navegador.
- Somente incorporar à `main` e publicar após passar na homologação e verificar backup/rollback.

**Importante:** registrar scripts e resultados de leitura **não** equivale a corrigir os saldos físicos nem a homologar transações.
