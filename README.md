# Code to Block — Backend

API REST do Code to Block: autentica usuários (local e Google), serve o catálogo de funções do Arduino, com o código-fonte e o bloco visual de cada uma, e guarda os projetos dos usuários.

> Este backend **não compila nem executa** código Arduino. Ele armazena e serve os dados que o frontend usa para montar a visualização em blocos (Blockly).

## Sumário

- [Tecnologias](#tecnologias)
- [Configuração do ambiente](#configuração-do-ambiente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Scripts](#scripts)
- [Testes](#testes)
- [API](#api)
- [Segurança](#segurança)
- [Estrutura de pastas](#estrutura-de-pastas)
- [Convenções](#convenções)
- [Documentação](#documentação)

## Tecnologias

| Área | Escolha |
|---|---|
| Aplicação | Node.js 22, NestJS 12, TypeScript |
| Banco de dados | PostgreSQL 16 com Prisma 7 |
| Autenticação | JWT, bcrypt e Google Identity Services |
| Validação | class-validator e Zod (variáveis de ambiente e bloco Blockly) |
| Testes | Vitest, Supertest, Testcontainers e Ajv |
| Qualidade | oxlint, Prettier, Spectral e GitHub Actions |

## Configuração do ambiente

### Pré-requisitos

- Node.js **22.22.3 ou mais novo** da linha 22 (com [nvm](https://github.com/nvm-sh/nvm): `nvm install` na pasta do projeto, que lê o `.nvmrc`)
- Docker com Docker Compose, para o banco local e os testes de integração
- Client ID OAuth 2.0 do Google, apenas para o login com Google (o mesmo do frontend; não precisa de Client Secret)

### Passos

```bash
git clone https://github.com/oficina-de-integracao-II/code-to-block-backend.git
cd code-to-block-backend

npm ci                       # instala e gera o Prisma Client
cp .env.example .env         # depois, preencha o JWT_SECRET
docker compose up -d --wait  # PostgreSQL local
npx prisma migrate deploy    # cria as tabelas
npx prisma db seed           # opcional: funções iniciais do catálogo
npm run start:dev
```

A API sobe em `http://localhost:3000`. Confira em `/health` e explore em `/docs`.

Para gerar um `JWT_SECRET`:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

O seed cria `Andar`, `ParaFrente`, `ParaTras`, `VireEsquerda`, `VireDireita` e `Pare`. Ele só cria o que falta e não desfaz alterações do administrador. Uma função inicial removida volta ao rodar de novo, a menos que outra já use o mesmo nome ou `type` de bloco.

Ao alterar o `schema.prisma`, crie a migration com `npx prisma migrate dev` e rode `npx prisma generate`.

Não há rota para promover um usuário a administrador. Faça isso no banco, com `npx prisma studio` ou:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'voce@example.com';
```

## Variáveis de ambiente

Copie o [`.env.example`](.env.example). A aplicação valida as variáveis dela na inicialização ([`env.schema.ts`](src/common/env.schema.ts)) e não sobe se alguma for inválida.

### Aplicação

| Variável | Obrigatória | Padrão | Descrição |
|---|---|---|---|
| `DATABASE_URL` | sim | — | Conexão com o PostgreSQL |
| `JWT_SECRET` | sim | — | Chave que assina os tokens |
| `JWT_EXPIRES_IN` | não | `1d` | Validade do token: número + unidade (`s`, `m`, `h`, `d`) |
| `GOOGLE_CLIENT_ID` | para o login Google | — | Audiência do ID token; sem ela, `POST /auth/google` responde 500 |
| `PORT` | não | `3000` | Porta HTTP |
| `CORS_ORIGIN` | não | `http://localhost:5173` | Origens liberadas, separadas por vírgula |

### Banco local e testes

| Variável | Padrão | Descrição |
|---|---|---|
| `POSTGRES_USER` | `user` | Usuário do banco criado pelo Docker Compose |
| `POSTGRES_PASSWORD` | `password` | Senha desse usuário |
| `POSTGRES_DB` | `arduino_blocks` | Nome do banco |
| `POSTGRES_PORT` | `5432` | Porta publicada no computador |
| `TEST_DATABASE_URL` | — | Banco **descartável** dos testes de integração; sem ela, o Testcontainers cria um |

> Os testes de integração apagam dados do banco de `TEST_DATABASE_URL`. Nunca aponte para um banco que você queira preservar.

Se mudar as variáveis `POSTGRES_*`, ajuste também a `DATABASE_URL`.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run start:dev` | Sobe a API e recarrega a cada mudança |
| `npm run start:debug` | Igual ao anterior, com o depurador |
| `npm run start` | Sobe a API uma vez |
| `npm run build` | Compila para `dist/` |
| `npm run start:prod` | Executa o build (o `openapi.yaml` precisa estar na raiz) |
| `npm run lint` | Lint com checagem de tipos em `src/`, `test/` e `prisma/` |
| `npm run lint:openapi` | Valida o contrato e os exemplos; avisos também falham |
| `npm run typecheck` | Checagem de tipos do projeto inteiro |
| `npm run format` | Formata o código TypeScript |
| `npm run format:check` | Confere a formatação sem alterar arquivos |
| `npm test` | Testes unitários |
| `npm run test:watch` | Testes unitários em modo contínuo |
| `npm run test:cov` | Testes unitários com cobertura |
| `npm run test:integration` | Testes de integração |

## Testes

### Estratégia

| Tipo | Onde | O que cobre |
|---|---|---|
| Unitário | `src/**/*.spec.ts`, ao lado do código | Services, controllers, guards, pipes e DTOs, sem banco nem rede |
| Integração | `test/integration/` | Rotas HTTP contra um PostgreSQL real, com as migrations aplicadas |
| Fluxo completo | `test/integration/full-flow.spec.ts` | Cadastro → login → catálogo → criar e carregar projeto → logout → token recusado |
| Contrato | `src/openapi.spec.ts` e `test/integration/openapi-contract.ts` | Rotas, autenticação e limites iguais ao `openapi.yaml`; respostas validadas com Ajv |

O Google nunca é chamado nos testes: o verificador ou a biblioteca são substituídos.

### Como escrever

- **Unitário:** troque dependências externas por `vi.fn()` ou por providers falsos no `Test.createTestingModule`.
- **Integração:** use `getTestDatabase()` e `cleanDatabase()` de [`setup.ts`](test/integration/setup.ts). Defina `DATABASE_URL` e só então importe o `AppModule` dinamicamente. Configure a aplicação com `setupApp()`.
- **Contrato:** em rotas novas, documente no `openapi.yaml` e valide as respostas com `expectMatchesContract(método, rota, res)`.

### Cobertura

`npm run test:cov` mede todo o `src/`, inclusive arquivos que nenhum teste importa (ficam de fora os testes, o código gerado e o `main.ts`). A cobertura considera só os testes unitários e falha abaixo destes mínimos de statements, branches, funções e linhas:

| Escopo | Mínimo |
|---|---|
| `src/auth/`, `src/functions/` e `src/projects/` | 70% |
| Projeto inteiro | 90% |

O relatório HTML fica em `coverage/index.html`. No CI, a tabela por módulo aparece no resumo da execução, e o relatório completo é anexado como o artefato `coverage-report`.

### Integração contínua

O [workflow](.github/workflows/ci.yml) roda em PRs e pushes para `develop` e `main`:

```
npm ci → contrato OpenAPI → formatação → lint → tipos → build
→ unitários com cobertura → integração (PostgreSQL do GitHub Actions)
```

## API

O contrato é o [`openapi.yaml`](openapi.yaml), servido como Swagger em `http://localhost:3000/docs`, com campos, limites, erros e exemplos. Rotas protegidas usam `Authorization: Bearer <accessToken>`, e todo erro segue o formato `{ statusCode, message, error }`.

| Método | Rota | Descrição | Acesso | RF |
|---|---|---|---|---|
| GET | `/health` | Verifica se a API está no ar | público | — |
| POST | `/auth/register` | Cadastro com e-mail e senha | público | RF01 |
| POST | `/auth/login` | Login com e-mail e senha | público | RF03 |
| POST | `/auth/google` | Login com ID token do Google | público | RF02 |
| GET | `/auth/me` | Usuário autenticado | autenticado | RF03 |
| POST | `/auth/logout` | Revoga o token atual | autenticado | RF04 |
| GET | `/functions` | Lista o catálogo | autenticado | RF06 |
| GET | `/functions/:id` | Detalha uma função | autenticado | RF07, RF08 |
| POST | `/functions` | Cria uma função | ADMIN | RF19 |
| PUT | `/functions/:id` | Substitui uma função | ADMIN | RF19 |
| DELETE | `/functions/:id` | Remove uma função | ADMIN | RF19 |
| POST | `/projects` | Cria um projeto | autenticado | RF05, RF17 |
| GET | `/projects` | Lista os seus projetos, com paginação | autenticado | RF05, RF18 |
| GET | `/projects/:id` | Carrega um projeto seu | dono | RF05, RF18 |
| PUT | `/projects/:id` | Atualiza um projeto seu | dono | RF05, RF17 |
| DELETE | `/projects/:id` | Remove um projeto seu | dono | — |

A coluna RF segue a numeração do [`REQUISITOS.md`](REQUISITOS.md), a fonte oficial dos requisitos.

Para proteger uma rota nova, use `@UseGuards(JwtAuthGuard)` com `@CurrentUser()`. Para restringir por perfil, use `@UseGuards(JwtAuthGuard, RolesGuard)` com `@Roles('ADMIN')`.

## Segurança

- **Cabeçalhos:** Helmet em todas as respostas, sem `X-Powered-By`.
- **CORS:** só as origens de `CORS_ORIGIN`.
- **Limite de tentativas em `/auth/*`:** 100 requisições por minuto por IP em cada rota e, em login e cadastro, 5 por minuto por IP + e-mail, para alunos na mesma rede não se bloquearem. Acima disso, 429.
- **Logs:** o [`SafeLogger`](src/common/safe-logger.ts) mascara senha, hash bcrypt, JWT e `Bearer`.
- **Entrada:** campos desconhecidos são recusados, há limite de profundidade e o caractere nulo é rejeitado nos textos livres de funções e projetos. O NestJS remove as chaves `__proto__`, `constructor` e `prototype` do corpo.
- **Projetos:** quem não é o dono recebe o mesmo 404 de um projeto inexistente.

## Estrutura de pastas

```
.
├── .github/             # workflow do CI e script do resumo de cobertura
├── docs/                # arquitetura
├── prisma/              # schema, migrations e seed
├── src/
│   ├── auth/            # cadastro, login, Google, logout e guards
│   ├── common/          # ambiente, filtro de erros, pipes, validadores e logger
│   ├── functions/       # catálogo de funções
│   ├── prisma/          # PrismaService
│   ├── projects/        # projetos dos usuários
│   ├── app.module.ts
│   ├── health.controller.ts
│   ├── setup-app.ts     # configuração HTTP compartilhada com os testes
│   └── main.ts
├── test/integration/    # testes de integração e fluxo completo
├── docker-compose.yml   # PostgreSQL local
└── openapi.yaml         # contrato da API
```

O Prisma Client é gerado em `src/generated/` e não é versionado.

## Convenções

- **Comentários:** em TypeScript, só JSDoc (`/** */`), acima da declaração e apenas quando explicar algo que o código não mostra. Sem comentários no meio do código; diretivas de ferramentas, como `prettier-ignore`, são exceção.
- **Contrato:** mudou uma rota, um campo ou um erro, atualize o `openapi.yaml` no mesmo PR.
- **PRs:** partem da `develop`, com título `[ID] descrição` e referência à issue. O CI precisa passar.

## Documentação

- [Arquitetura](docs/arquitetura.md): componentes, fluxo de requisição, modelo de dados e decisões
- [Contrato da API](openapi.yaml)
- [Requisitos funcionais](REQUISITOS.md)
