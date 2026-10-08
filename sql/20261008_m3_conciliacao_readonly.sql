-- M3 | Conciliação pré-homologação. CONSULTAS APENAS DE LEITURA.
-- Não atualiza nem cria registros. Execute sobre o banco de homologação
-- e compare com os indicadores do M3.
--
-- 1. Saldos de estoque por item: base + entradas - saídas.
with movimentos as (
  select item_id,
    coalesce(sum(quantidade) filter (where tipo='entrada'),0) as entradas,
    coalesce(sum(quantidade) filter (where tipo='saida'),0) as saidas
  from public.inv_movimentacoes group by item_id
)
select i.id as item_estoque, i.produto, i.unidade,
  i.atual_base, coalesce(m.entradas,0) entradas,
  coalesce(m.saidas,0) saidas,
  coalesce(i.atual_base,0) + coalesce(m.entradas,0) - coalesce(m.saidas,0) saldo_fisico,
  case
    when coalesce(i.atual_base,0) + coalesce(m.entradas,0) - coalesce(m.saidas,0)<0
      then 'SALDO_NEGATIVO: conciliacao manual'
    when coalesce(btrim(i.unidade),'')='' then 'UNIDADE_AUSENTE: revisao obrigatoria'
    else 'SEM_ALERTA_BASICO'
  end diagnostico
from public.inv_itens i left join movimentos m on m.item_id=i.id
order by diagnostico, i.produto;

-- 2. Itens importados para o contrato e possibilidade de associação física.
-- Apenas diagnóstico: igualdade de nome/unidade NÃO autoriza vinculação automática.
select c.centro_id,c.item_id,c.nome as produto_contrato,
  c.unidade as unidade_contrato,c.quantidade as contratado,
  count(i.id) filter (where lower(btrim(i.produto))=lower(btrim(c.nome))) as nomes_iguais,
  count(i.id) filter (
    where lower(btrim(i.produto))=lower(btrim(c.nome))
      and lower(btrim(i.unidade))=lower(btrim(c.unidade))) as nome_unidade_iguais
from public.gdc_itens_centro c
left join public.inv_itens i on lower(btrim(i.produto))=lower(btrim(c.nome))
group by c.centro_id,c.item_id,c.nome,c.unidade,c.quantidade
order by c.centro_id,c.nome;

-- 3. Consistência histórica das requisições sem alterações.
select r.id,r.status,
  r.status=coalesce(r.payload->>'status','') as status_confere,
  r.projeto_id=coalesce(r.payload->>'projetoId','') as centro_confere,
  case when jsonb_typeof(r.payload->'itens')='array'
       then jsonb_array_length(r.payload->'itens') else null end as itens
from public.m3_requisicoes_estoque r
order by r.created_at desc;

-- 4. Conciliar reservas quando as migrações tiverem sido instaladas:
-- disponível_regular = greatest(0, quantidade - sum(reservado_regular+entregue_regular))
-- exceções mantidas separadas e somente com autorização explícita.
-- Não executar no projeto principal antes de ambiente isolado e homologação.
