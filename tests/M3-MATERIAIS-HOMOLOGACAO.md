# M3 — matriz de homologação de materiais

**Estado:** implementacao em preparacao; testes reais de banco e navegacao NAO executados.
**Ambiente:** branch isolada `feat/m3-reservas-integracao-2026-10-08`.
**Banco de producao:** schema nao alterado.

## Pré-requisitos para homologação
- Criar ambiente separado Supabase (sem copiar credenciais de produção ao GitHub).
- Revisar as quatro migrações SQL na ordem 1 a 4.
- Mapear explicitamente `gdc_itens_centro(centro_id,item_id)` com `inv_itens.id` e `inv_centros_custo.id`.
- Assegurar que unidades de medida sejam compatíveis e que a base física exista.
- Validar RLS, permissões de aprovação regular, exceção contratual e inserção em inventário.
- Não acionar o atendimento antigo `M3Bridge.atenderEstoque` no fluxo novo.

## Cenários obrigatórios
| Cenário | Resultado esperado |
|---|---|
| 10 contratados, 2 já comprometidos, pedido 3 | reserva regular 3; disponível 5 |
| 10 contratados, 8 comprometidos, pedido 5 | reserva regular 2; excedente 3 aguardando autorização |
| contratado 0, pedido 4 | regular 0; excedente 4 com justificativa/autorização |
| duas aprovações simultâneas sobre último saldo | travas por item, nenhuma sobrerreserva |
| usuário sem permissão especial autoriza excedente | rejeitar sem registro de reserva excepcional |
| autorização com justificativa menor que 10 caracteres | rejeitar |
| entrega com 4 regular e 3 excepcional reservados, entrega 5 | entregue regular 4, excepcional 1, excepcional reservado 2 |
| entregar 4 quando estoque físico=2 | operação rejeitada e zero baixa |
| repetir exatamente a referência de entrega | retorna como duplicada, sem novo movimento |
| cancelar antes da entrega | libera apenas a reserva |
| cancelar após entrega parcial | mantém entrega, libera não entregue |
| reimportar planilha com movimentações | não perder reservas, eventos ou histórico |
| SC/OC de compra | preservar regras, sem finalizar diretamente por baixa |
| permissão inv. insuficiente | não baixar estoque |
| unidade incompatível entre contrato e estoque | bloquear entrega até corrigir vínculo |
| item fora do contrato correto | bloquear reserva/entrega |
| payload vazio/nulo e quantidade inválida | bloquear antes de qualquer gravação |

## Verificações estáticas realizadas
- Nove cenários de matemática de reserva/entrega/saldo executados em JavaScript: 9 aprovados, 0 falhas.
- Compilação sintática JavaScript dos scripts HTML da branch e do HTML legado incorporado: sem erros no momento da verificação.
- Migrações ainda sem compilação/execução PostgreSQL em banco isolado; exigida antes de ativar.
- Proteção temporária na **branch de prévia** impede baixa pelo atendimento legado enquanto a integração não estiver homologada; `main` segue preservada.

## Pendências funcionais
1. Conferir SQL em ambiente de homologação e ajustar migrações conforme resultados.
2. Conectar botões de Aprovar/Autorizar Excedente/Entregar/Cancelar às novas RPCs da bridge.
3. Carregar saldos de reserva em tempo real na Solicitação e no Inventário Dinâmico.
4. Projetar fluxo de SC para falta física sem pular compras; conciliar com estoque após compra.
5. Tratar recusas especiais, devoluções e reversões contratuais conforme regras de negócio.
6. Atualizar os testes automatizados de permissões e dados sincronizados.
7. Aprovar visualmente e executar testes reais com perfis por setor antes de publicar.

**Não confundir PREPARADO com ATIVO:** os novos procedimentos ainda não estão em produção.
