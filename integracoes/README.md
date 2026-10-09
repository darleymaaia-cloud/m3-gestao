# M3 — integrações em desenvolvimento

Implementação em desenvolvimento. O modelo JS continua isolado; a primeira etapa de cadastro e homologação já possui persistência e permissões no banco de testes huovujsybpvfttsjylvs. Não há conexão do site a esses novos objetos. Main e banco de produção permanecem sem alterações deste trabalho.

## Implementado e exercitado com dados fictícios

- Importação de XML NF-e com namespace, chave e dígito verificador, descrição, quantidade, fornecedor e valores. Rejeita campos ausentes/repetidos, XML malformado, DTD/entidades externas e total divergente. Preço unitário preserva precisão fiscal. Série do equipamento não é presumida.
- Separação entre importação e recebimento físico; entradas somente no central, recebimento parcial, limites e repetição idempotente no modelo isolado.
- Proposta de cadastro existente, homologação central e sequências PAT/FRT independentes no modelo isolado.
- Empréstimo com aceite do destino, liberação pelo Estoque, recebedor, devolução e origem preservada. Bloqueio e liberação mediante evidências.
- Baixa com pareceres de Patrimônio e Financeiro e Diretoria segundo limite/criticidade. Sem limite configurado, o exemplo exige Diretoria. Esse comportamento é uma decisão conservadora de desenvolvimento, não um parâmetro aprovado recuperado.
- Operação financeira única, estágios separados, vínculo direto ao ativo, pagador do empréstimo e depreciação na origem. Rateio precisa reconciliar cada estágio e ser documentado/autorizado.
- Inventário com conferência, homologação com ressalvas e pendências mantidas; encerramento exige evidência e autorizações aplicáveis.
- Alertas por data, km ou horas.

## Limitações obrigatórias antes de produção

O ator, permissões, aprovações, configuração de limites e dados da OC são parâmetros confiáveis somente nos testes. No servidor, devem vir do Supabase Auth, tabelas protegidas e registros autenticados. Jamais aceitar esses campos como autorização do navegador.

O modelo em memória não é persistência transacional e não prova concorrência, RLS, isolamento entre usuários ou segurança das operações reais. PAT/FRT precisam de sequências no banco; recebimentos exigem transações, bloqueios e constraints únicos no banco. IDs/autorizações do exemplo não podem ser reutilizados em produção.

Ainda pendentes: correspondência de itens/fornecedor com a OC real, divergências fiscais, geração patrimonial ligada às entradas, sincronização com inventário existente, parcelas e pagamentos reais, rateios com autoria verificada, escalonamento automático, cálculo periódico de depreciação, manutenção completa, painel de rentabilidade e todos os extras cujo texto não foi recuperado.

O extrator não verifica assinatura/autenticidade na SEFAZ, não interpreta PDF/imagem e não confirma série de equipamento. Seu teste usa XML sintético; validação fiscal real ainda pendente.

## Banco isolado: etapa 1

db/patrimonio-etapa1.sql contém a estrutura experimental m3_lab, propostas de ativos, homologação por Patrimônio/Frotas, códigos sequenciais e eventos com auth.uid(). As permissões ficam em tabelas privadas; atribuições não podem ser alteradas pelo cliente. O código não autoriza por user_metadata e não libera escrita direta nos ativos. db/test-patrimonio.sql passou em 19 verificações SQL com identidade simulada, antes e depois da reversão/reaplicação.

db/reverter-patrimonio-etapa1.sql foi executado e reaplicado no projeto de testes. Recusa reversão com registros; não usar para desfazer uma implantação com dados. Sequências podem ter lacunas depois de rollback. db/proteger-trigger-rls.sql remove a execução cliente do event trigger criado pelo painel, mantendo o RLS automático. O advisor não registra WARN/ERROR de segurança nessa etapa; duas informações sobre RLS sem políticas em tabelas internas são intencionais (acesso cliente negado).

A estrutura das 23 tabelas e 237 colunas legadas foi reproduzida sem dados reais para testes de compatibilidade. Nove verificações das transições de compra passaram. Essa reprodução não equivale a um pg_dump completo, nem restaura Auth, Storage, índices adicionais, event triggers ou configurações do projeto de produção. Não é uma migration para produção.

Ainda falta integração HTTP/Auth real, concorrência, recebimento físico ligado à OC aprovada, migração das atribuições do perfil existente e todos os módulos listados acima. Não executar os SQL experimentais em produção.

## Correção do importador de contratos

O index candidato altera somente três regras dentro do legado incorporado: excluir abas de cargos/mão de obra, excluir calça/camisa/meia independentemente da aba e representar depreciação ausente por zero na importação. Teste com XLSX autorizado: 20 abas, 86 linhas reconhecidas (20 equipamentos, 26 materiais, 40 uniforme/EPI); 17 verificações incluindo confirmação local sem movimento físico e preservação de saldo já movimentado. Persistência foi simulada nesse teste. Os 37 checks de regressão existentes passaram no index candidato. Arquivo real e backups não pertencem ao repositório.

## Testes

Teste de regras: node --test tests/regras.test.cjs tests/aprovacoes.test.cjs

Teste de XML: node --test tests/nfe.test.cjs, com Playwright/Chromium previamente disponíveis. O arquivo de teste aceita M3_PLAYWRIGHT_MODULE e M3_CHROME_PATH para usar uma instalação existente. Não contém chaves ou credenciais.

O HTML de desenvolvimento é autossuficiente, sem acesso à rede. Demonstra cadastro existente, não geração automática dos quatro patrimônios da NF.
