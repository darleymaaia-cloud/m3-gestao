# M3 — Bateria de testes gerais (08/10/2026)

**Escopo:** branch `feat/m3-reservas-integracao-2026-10-08`, leitura de dados reais do Supabase, teste de rotinas puras e dados sintéticos. **Nenhuma escrita ao banco de produção foi executada.**

## Resultado resumido

| Frente | Executado | Resultado |
|---|---|---|
| Sincronização de contratos e status das solicitações | 11 testes de funções reais isoladas com dados fictícios | 11 aprovados |
| Renderização segura de nomes e IDs importados | 5 testes de execução isolada | 5 aprovados, com correção em branch |
| Parser real do importador incorporado ao HTML | 9 casos sintéticos (EPIs, zero, duplicado, moeda, depreciação) | 9 aprovados |
| Matemática de reservas, excedentes e entregas | 9.900 cenários aritméticos simulados | 9.900 aprovados |
| Garantias estáticas dos quatro SQLs preparados | 20 assertivas sobre conteúdo/estruturas dos scripts | 20 aprovadas, **não executam SQL** |
| Compilação do JavaScript incorporado no HTML e iframe legado | Análise sintática de scripts | Sem erro sintático detectado |
| Integridade do banco real | Consultas agregadas, somente leitura | Achados descritos abaixo |
| Fluxo SC/OC | Triggers encontrados; sem pedidos existentes | Transições reais não testadas |
| Vercel | Deployments de prévia e produção consultados | Status READY; navegador/login não testados |
| PostgreSQL homologação | Não executado: sem branch Supabase disponível | Bloqueador para liberar em produção |

## Achados do banco de produção (somente leitura)

- `gdc_itens_centro`: 135 itens; 17 com quantidade zero (suportados pela importação); 135 com dados de origem importada; 130 com depreciação informada; nenhum contrato com quantidade negativa.
- `m3_requisicoes_estoque`: 3 registros, todos com status e projeto conciliados com o JSON; 5 linhas de itens, todas vinculadas a itens de contrato existentes.
- `inv_itens`: 162 itens; **9 com saldo físico total negativo**, mínimo -11; esses 9 têm `atual_base` negativo. **24 com unidade não preenchida**.
- Correspondência cruzada por nome exato: 12/135 itens contratuais encontrados no Inventário Geral; somente 10 também coincidem em unidade. A vinculação requer mapeamento explícito revisado, nunca inferência cega por nome.
- SC/OC: `m3_solicitacoes_compra` sem registros nesta leitura. Há triggers de código sequencial e máquina de estados de compra.
- RLS ativa nas tabelas verificadas de contratos, inventário, movimentação, solicitações, SC e financeiro.
- Nenhuma tabela/função `m3_material_*` das novas migrações estava instalada na produção.

## Correções efetuadas exclusivamente na branch

1. Separação dos campos `quantidade` contratual versus `cota` e `saldo` financeiros.
2. Sanitização de nome/unidade/ID de item importado na tabela de Solicitação de Material; handler migrado de atributo inline para `addEventListener`.
3. Identificadores de idempotência de entrega qualificados por requisição para evitar colisões entre solicitações.
4. Auditoria de autorização excepcional reforçada com valor unitário e valor excedente estimado.
5. Atendimento legado temporariamente indisponível na prévia enquanto não houver validação das RPCs de reserva/entrega.

## Limitações críticas e decisão

**NÃO PUBLICAR A NOVA INTEGRAÇÃO NESTE ESTADO.**

As migrações PostgreSQL não foram executadas nem validadas em ambiente isolado. Não há testes reais autenticados com perfis de Operacional, Estoque, Diretoria e Administração; sem SC/OC reais de teste não é possível comprovar o fluxo integral. A interface completa dos novos botões e leitura em tempo real das reservas também continua pendente.

Antes de homologar:
1. Disponibilizar banco Supabase de homologação separado (branch de projeto requer consulta/aprovação de possível custo).
2. Corrigir/conferir os 9 saldos negativos históricos com o responsável de estoque, **sem ajustar automaticamente dados operacionais**.
3. Preencher/mapejar unidades de 24 itens que não possuem unidade, quando aplicável, e estabelecer vínculo explícito entre itens contratuais e físicos.
4. Executar as quatro migrações no banco de homologação, validar segurança RLS e autenticação e repetir testes concorrentes/idempotentes.
5. Testar SC/OC completo, comprovante de pagamento, permissões e layout em navegador.
6. Conferir a importação com a planilha real usada na apresentação.

**Nenhuma alteração na branch `main`, no schema da produção ou nas movimentações existentes foi realizada durante esta bateria.**
