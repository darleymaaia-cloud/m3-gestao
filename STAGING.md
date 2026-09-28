# M3 — Requisições e Compras (demonstração isolada)

Branch: `staging/requisicoes-compras-mock-2026-09-28`.
Backup completo do código, criado antes das alterações: `backup/pre-requisicoes-compras-2026-09-28`, commit `305c0e0f53f6894f2a0c7503e747f2a51e49fb6e`.

## Acesso

Sirva esta pasta com qualquer servidor HTTP estático e abra `/staging.html` (a raiz também redireciona para esta tela). Não precisa instalar dependências. Um preview automático do Vercel, se habilitado para a branch, usará essa entrada. Não publique nem faça merge desta branch em produção.

## Roteiro de teste

1. Selecione **Gestor de projetos**. Escolha EMBRAPA, solicite 20 pares de luvas e deixe os demais itens em zero. Confira o triângulo vermelho e envie ao Estoque.
2. Selecione **Operador de estoque**. Na nova requisição, atenda o saldo disponível. O estoque passa de 8 para 0 pares; o saldo contratual de luvas passa de 15 para 7. Converta os 12 pares restantes em compra.
3. Selecione **Compras**. Localize a solicitação em aberto. Cadastre duas cotações do mesmo item, de fornecedores diferentes, por R$ 10 e R$ 9. Marque a proposta simulada. A solicitação segue para Em Andamento / Cotações.
4. Confira o menor preço e consolide a OC. A ordem fica congelada e aguarda aprovação. Compras não pode dar o OK.
5. Selecione **Diretor Financeiro**, localize a OC em Aprovação Financeira / Diretoria e clique em **Dar OK**.
6. Volte para **Compras**, entre em Envio / Finalização e simule o envio. Confira **Enviado ao Financeiro**. Anexe NF e Boleto simulados, visualize os documentos e finalize.
7. Recarregue a página e confirme a persistência. Para repetir do início, use **Restaurar dados de demonstração**.

## Escopo e isolamento

- Três projetos, quatro materiais, duas requisições iniciais e seis solicitações de compra com exemplos em todas as etapas, incluindo cotações, propostas, OCs, NF e Boleto.
- Estado único em `localStorage`, chave `m3.staging.suprimentos.v1`. Nenhuma migration, SDK ou chamada ao Supabase no módulo. Política de conteúdo bloqueia conexões de rede.
- Perfis são simulados, com restrições nas ações e no motor de regras. Não representam autenticação ou segurança de produção. Todos os projetos mockados são acessíveis ao gestor da demonstração.
- O código preexistente permanece em `index.html`, com os dois blocos JavaScript e suas 203 funções inalterados. Um bloqueio de execução no início do arquivo impede a inicialização de produção nesta branch; o redirecionamento abre exclusivamente o staging.
- Anexos são documentos textuais fictícios visualizáveis; nenhum arquivo real é enviado. Envio ao Financeiro altera somente o status local. Finalizar compra não simula recebimento físico ou outra baixa contratual.
- Cotação deve informar preço positivo por unidade. Seleção por menor preço por item; empates usam nome do fornecedor. OC consolidada identifica cada fornecedor.
- Persistência pode ser apagada pelo navegador; não há sincronização entre computadores. Mudanças em outra aba atualizam a tela.

## Validação

`node test-staging.cjs`: nove grupos de testes para sintaxe, isolamento, massa inicial, quantidades, permissões, baixa sem duplicidade, faltantes, menor preço, bloqueio da OC, aprovação, anexos e finalização.

Comparação com o backup: 203 funções antes e depois, nenhum nome removido, conteúdo dos scripts originais idêntico. Fluxo completo também executado pela interface do navegador, inclusive persistência após recarregar.
