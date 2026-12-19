# Oficina OS

Sistema de gestão de ordens de serviço para assistências técnicas, oficinas e prestadores de serviços. Inclui clientes, equipamentos, catálogo, ordens, pagamentos externos, indicadores, relatórios, administração e auditoria.

A interface está em português brasileiro, com tema claro e escuro, valores em BRL e fuso padrão `America/Sao_Paulo`.

## Tecnologias e estrutura

| Caminho             | Responsabilidade                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `apps/web`          | React, TypeScript, Vite, Router, TanStack Query, Tailwind, React Hook Form, Zod, Lucide e Recharts |
| `apps/api/src`      | Express, autenticação com sessão, middlewares, serviços de negócio e REST                          |
| `apps/api/prisma`   | Schema, migrations versionadas e seed MySQL                                                        |
| `packages/shared`   | Tipos e rótulos compartilhados                                                                     |
| `infra`             | Inicialização local, configuração de produção e entrada Docker                                     |
| `tests`             | Vitest, React Testing Library, Supertest e Playwright                                              |
| `.github/workflows` | Integração contínua e build de imagem                                                              |

Veja os diagramas e as decisões do projeto em [Arquitetura](docs/arquitetura.md) e os formatos de requisição em [Contratos](docs/contracts.md). Use o [mapa de manutenção](docs/manutencao.md) para localizar login, rotas, ordens e relatórios no código.

## Executar com Docker

Requer Git, Docker com Compose v2 e Node.js 22 LTS ou 24 LTS para gerar a configuração inicial.

```sh
node infra/setup-env.mjs
docker compose up --build -d --wait
docker compose run --rm --entrypoint node app apps/api/dist-prisma/seed.js
```

Acesse `http://localhost:3000`. O setup gera senhas locais e grava no arquivo `.env`, ignorado pelo Git. Ele preserva um arquivo existente. Migrations são aplicadas antes de iniciar o servidor. O volume `mysql-data` preserva o banco entre execuções.

Para liberar uma porta em uso, escolha portas ao gerar o arquivo, como `PORT=3001 MYSQL_PORT=33306 node infra/setup-env.mjs`. A porta MySQL publicada é acessível pelo host local. O MySQL no Docker usa a porta interna 3306.

### Contas de demonstração

| Perfil        | E-mail                          |
| ------------- | ------------------------------- |
| Administrador | `admin@demo.oficinaos.test`     |
| Atendente     | `atendente@demo.oficinaos.test` |
| Técnico       | `tecnico@demo.oficinaos.test`   |

Use o valor de `DEMO_PASSWORD` do seu `.env`. O seed de demonstração é habilitado por `SEED_DEMO=true` e cria dados fictícios para exploração local. Mantenha a senha exclusiva de cada ambiente. Para interromper, use `docker compose down` e mantenha o volume.

## Executar sem Docker

Instale Node.js 22 LTS ou 24 LTS e disponibilize um MySQL 8.4. Crie os schemas `oficina` e `oficina_test` e um usuário que tenha acesso explícito a ambos somente na instância local. Gere o `.env` e ajuste `DATABASE_URL` e `TEST_DATABASE_URL` conforme o MySQL provisionado.

```sh
node infra/setup-env.mjs
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
APP_ORIGIN=http://localhost:5173 npm run dev
```

Abra `http://localhost:5173`. O servidor Express fica na porta 3000 e o Vite encaminha as chamadas da API para ele. Também é possível subir apenas o MySQL com `docker compose up -d --wait db`.

## Migrations, seed e testes

```sh
npm run db:migrate
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
```

A suíte de integração e a E2E precisam de um `TEST_DATABASE_URL` cujo schema termine em `_test` e seja diferente do schema operacional. Elas aplicam a migration nesse schema isolado. Em Linux com Chromium instalado, use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` para a E2E. Mantenha o lockfile versionado e use `npm ci` para reproduzir as dependências.

O build gera JavaScript para o Express e arquivos estáticos para a SPA. Execute `npm start` após o build para conferir a versão empacotada com a configuração local. Use `npm run format` para aplicar o Prettier. O pipeline em GitHub Actions executa validações, testes e build de imagem.

## API

A base REST é `/api/v1`. A especificação OpenAPI está em `/api/v1/openapi.json` e a interface Swagger em `/api/docs`. Consulte [Contratos](docs/contracts.md) para recursos, filtros, paginação e sessão. `GET /health` e `GET /api/v1/health` verificam o acesso ao banco.

## Produção

1. Crie um banco e um usuário MySQL dedicados. Aplique as migrations e mantenha o backup da base conforme sua política operacional.
2. Configure `NODE_ENV=production`, `APP_ORIGIN` com a URL HTTPS pública, `SESSION_SECRET` aleatório com pelo menos 32 caracteres e `DATABASE_URL`. Use `TRUST_PROXY` conforme a topologia do proxy TLS.
3. Crie o primeiro administrador com `ADMIN_EMAIL` e `ADMIN_PASSWORD` no ambiente de execução do seed. Execute `node apps/api/dist-prisma/seed.js` dentro da imagem e remova as variáveis de bootstrap após a criação.
4. Inicie a imagem. A entrada aplica as migrations. Em implantação com uma etapa separada de migration, defina `RUN_MIGRATIONS=false` nos processos web após aplicar a migration.
5. Use `GET /health` para prontidão. Publique somente a porta HTTP do app atrás de HTTPS.

Consulte [.env.production.example](.env.production.example) para a configuração. Para Compose com MySQL externo e proxy no host, execute `docker compose --env-file .env.production -f infra/compose.production.yaml up --build -d`.

### MySQL externo e Aiven

Aponte `DATABASE_URL` para o host, porta e schema do serviço. Codifique os caracteres reservados das credenciais na URL. Monte o certificado CA do provedor no caminho usado pelo Prisma, por exemplo com os parâmetros `?sslaccept=strict&sslcert=/run/secrets/mysql-ca.pem`. Restrinja o acesso do MySQL às origens autorizadas e confirme a prontidão após aplicar as migrations.

### Render

Crie um Web Service do tipo Docker apontando para o Dockerfile raiz, configure os segredos no painel e associe o MySQL externo. Configure o health check em `/health` e a origem pública HTTPS em `APP_ORIGIN`. O processo lê a porta definida pelo provedor. Antes de liberar o acesso, execute o bootstrap administrativo no ambiente com acesso ao banco. A imagem entrega a SPA e a API pelo mesmo serviço.

## Escopo operacional

Pagamentos são registros de transações realizadas fora do sistema. A aplicação trabalha com uma empresa por instalação. Os perfis iniciais têm permissões predefinidas. O rate limiting usa contadores por processo e a configuração padrão executa uma instância web. Configure retenção, acesso e rotinas de backup conforme as necessidades da operação e o tratamento dos dados pessoais.

## Validação da entrega

A suíte executou 18 testes unitários e de componentes, 13 testes de integração com MySQL 8.4 e 3 cenários Playwright em Chromium. Foram verificados o build, lint, tipos, formatação, migrations, seed idempotente, startup, health check, Swagger, PDF, CSV e cookies de produção. A auditoria npm retornou zero vulnerabilidades conhecidas.

Os arquivos Compose passaram na validação de configuração. A execução completa do Compose e a construção da imagem final ficaram pendentes neste ambiente. O armazenamento do Docker retornou `ENOSPC` ao provisionar o segundo contêiner MySQL para validar o Compose, enquanto o MySQL utilizado pelos testes já estava em execução. A configuração para MySQL externo e Render é fornecida para execução no ambiente de destino.
