# Mapa de manutenção do Oficina OS

Use este mapa junto com a [arquitetura](arquitetura.md), os [contratos da API](contracts.md) e o [guia de execução](../README.md).

## 1. Siga o login da tela ao banco

1. [Rotas do React](../apps/web/src/main.tsx) levam `/login` ao [formulário](../apps/web/src/features/auth/LoginPage.tsx).
2. O [cliente de autenticação](../apps/web/src/features/auth/auth.ts) busca a sessão e chama `POST /api/v1/auth/login`. O [cliente HTTP](../apps/web/src/lib/api.ts) envia o token CSRF nas escritas.
3. O [roteador de autenticação](../apps/api/src/auth/router.ts) define login, logout e sessão. O [serviço](../apps/api/src/auth/service.ts) consulta o usuário e confere a senha usando bcrypt.
4. O [Express](../apps/api/src/app.ts) monta a sessão e os middlewares. A [autorização no backend](../apps/api/src/middleware/auth.ts) verifica papéis e permissões. Esconder um link na interface não protege a API.

Não há cadastro público de contas da equipe. O primeiro administrador é criado no [seed](../apps/api/prisma/seed.ts); os demais usuários são gerenciados pelas [rotas de administração](../apps/api/src/admin/router.ts).

## 2. Localize as rotas e as regras

- [Operações](../apps/api/src/operations/router.ts): clientes, equipamentos, serviços, ordens, histórico, PDF e pagamentos da ordem.
- [Controlador de ordens](../apps/api/src/operations/orders.controller.ts) e [serviço de ordens](../apps/api/src/operations/orders.service.ts): entrada HTTP, validação, transições de estado, valores e gravação.
- [Indicadores e relatórios](../apps/api/src/insights/index.ts): dashboard, relatórios e exportações. Para ver parâmetros e respostas, use `/api/docs`.
- [Esquema Prisma](../apps/api/prisma/schema.prisma): a ordem pertence a um cliente, pode apontar para equipamento e técnico, e contém itens, pagamentos e histórico. Cada pagamento aponta para a ordem e para o usuário que o registrou.

## 3. Entenda o financeiro

A [tela financeira](../apps/web/src/features/insights/FinancePage.tsx) consulta o relatório da API. O [repositório de indicadores](../apps/api/src/insights/repository.ts) soma o faturamento pela conclusão da ordem (`completedAt`) e o recebido pela data de cada pagamento (`paidAt`). O [módulo de período](../apps/api/src/insights/period.ts) converte as datas no fuso da empresa. Para saber o saldo de uma ordem, consulte o detalhe da ordem: o pendente agregado no relatório tem seu próprio recorte pela criação das ordens.

Exemplo: uma ordem de R$ 180 é concluída no dia 12, com R$ 60 recebidos no dia 11 e R$ 120 no dia 13. Nos relatórios diários, os pares (faturado, recebido) são (0, 60), (180, 0) e (0, 120). O saldo da ordem termina em zero. Os pagamentos registram recebimentos externos, não efetuam cobranças.

## 4. Teste antes de publicar

- Use um MySQL separado, com schema terminado em `_test`, para [integração](../tests/integration/api.test.ts) e [fluxo no navegador](../tests/e2e/workflow.spec.ts). Não use a URL da base pública para testes.
- A [integração contínua](../.github/workflows/ci.yml) aplica migrations no banco isolado, verifica lint, tipos e build, e roda as suítes.
- O [Dockerfile](../Dockerfile) empacota web e API. A [entrada de produção](../infra/entrypoint.sh) aplica migrations antes de iniciar o Express. Depois de publicar, confirme `/health` e confira a tela de login e um fluxo autorizado.
- Antes de importar dados reais, confirme a retenção do provedor, prepare uma cópia independente e ensaie a restauração numa base isolada. Nunca inclua chaves, senhas, dados de clientes ou arquivos `.env` no Git.
- Consulte o [guia de operação piloto](operacao-piloto.md) para retenção, restauração e medições em homologação.
