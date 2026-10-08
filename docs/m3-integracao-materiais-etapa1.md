# M3 | Integração entre contrato, requisição e estoque — etapa 1

**Status:** implementação inicial no GitHub, **não homologada**. Nenhuma migração foi aplicada no Supabase.

## Inspeção realizada (08/10/2026)
- Branch base: `main` no commit `9395881fc0abf6ac2acbaf745d14600029f8f2fa`.
- Backup: `backup/m3-pre-integracao-2026-10-08`.
- A tabela `gdc_itens_centro` possui `quantidade`, `preco_licitado`, `cota` e `saldo` como campos distintos.
- Leitura agregada: 135 itens, 118 com quantidade importada > 0; `cota` zerada para todos os 135. Portanto, `cota` e `saldo` não podem ser usados como limite quantitativo.
- O frontend atual usa `saldoContratual: Number(it.saldo ?? it.cota ?? 0)` e compara esse valor com `qtdSolicitada`: **defeito confirmado de semântica**.
- A rotina `processarAtendimentoEstoque` chama `M3Bridge.atenderEstoque` antes de persistir o status da requisição. Isso impõe risco de baixa física sem transição de workflow persistida caso a sincronização falhe.
- Requisições atuais: `public.m3_requisicoes_estoque`, `payload jsonb`, com `itens` contendo `id`, `nome`, `unidade`, `qtdSolicitada` e `ultrapassouCota`.

## Modelo em preparação
- `m3_material_reservas`: separa reservado regular, reservado excepcional, entregue regular e entregue excepcional por requisição e item.
- `m3_material_eventos`: trilha de auditoria idempotente de autorizações, entregas, cancelamentos e ajustes.
- O saldo quantitativo contratual deverá ser derivado de `gdc_itens_centro.quantidade`, enquanto estoque físico será derivado exclusivamente das movimentações reais do inventário.
- **Ainda não criar saldos por simples soma no navegador**: transições exigem transações no banco, travamento do item, validação de permissões e prevenção de concorrência.
- Exceções exigem justificativa, autorização específica e registro do excedente. O contrato não é ampliado implicitamente.
- Não compartilhar dados entre contratos por igualdade apenas do nome do produto: usar `centro_id` + `item_id` para vinculação contratual. A associação a `inv_itens` precisa de mapeamento explícito verificado.

## Próximos passos obrigatórios (antes de homologação)
1. Conferir que `M3Bridge.snapshot()` exporta `quantidade` do contrato e implementar correção no frontend.
2. Implementar funções PostgreSQL/RPC para solicitar/aprovar/reservar/autorizar excedente/confirmar entrega e cancelar, com serialização das operações.
3. Adaptar o fluxo atual do Estoque para **não** chamar `atenderEstoque` antes de registrar aprovação/reserva.
4. Confirmar vínculo com inventário físico sem duplicar saídas: uma chave de idempotência por entrega efetiva.
5. Completar políticas de acesso por papel e permissão individual de exceção. Sem aprovação automática do excedente.
6. Plano de backfill não destrutivo para registros antigos e conciliação financeira sem dupla contabilização.
7. Criar ambiente de homologação, testar integrações end-to-end, conciliação e regressão de SC/OC.
8. Só aplicar DDL fora do GitHub e publicar após validação e autorização expressa.

## Advertência
O arquivo `sql/20261008_m3_material_reservas_etapa1.sql` é somente a **primeira migração proposta**, ainda não testada. Não contém RPCs de transição nem backfill; isoladamente não implementa o fluxo final.
