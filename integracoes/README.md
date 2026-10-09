# M3 — integrações em desenvolvimento

Implementação isolada de regras e extração de XML NF-e. Não está conectada ao banco e não constitui autorização no servidor. Nenhuma alteração no index.html de produção foi feita.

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

As migrations, rollback, restauração em PostgreSQL e testes integrados dependem do projeto separado m3-testes-integracoes. Não executar migrations deste trabalho na produção enquanto essas evidências não existirem.

## Testes

Teste de regras: node --test tests/regras.test.cjs tests/aprovacoes.test.cjs

Teste de XML: node --test tests/nfe.test.cjs, com Playwright/Chromium previamente disponíveis. O arquivo de teste aceita M3_PLAYWRIGHT_MODULE e M3_CHROME_PATH para usar uma instalação existente. Não contém chaves ou credenciais.

O HTML de desenvolvimento é autossuficiente, sem acesso à rede. Demonstra cadastro existente, não geração automática dos quatro patrimônios da NF.
