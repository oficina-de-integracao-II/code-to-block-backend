# Arquitetura

Monólito modular em NestJS que expõe uma API REST em JSON. O backend **não compila nem executa** código Arduino: apenas armazena e serve os dados que o frontend usa para montar os blocos (Blockly).

## Componentes

```mermaid
flowchart TB
    frontend["Frontend (SPA, outro repositório)"]
    google["Google Identity Services"]

    subgraph api["API NestJS"]
        direction TB
        setup["Configuração HTTP<br/>Helmet, CORS, validação, filtro de erros, Swagger"]
        auth["Auth<br/>cadastro, login, Google, logout"]
        functions["Functions<br/>catálogo de funções"]
        projects["Projects<br/>projetos do usuário"]
        prisma["PrismaService"]

        setup --> auth
        setup --> functions
        setup --> projects
        functions -. "guards" .-> auth
        projects -. "guard JWT" .-> auth
        auth --> prisma
        functions --> prisma
        projects --> prisma
    end

    db[("PostgreSQL")]

    frontend -- "HTTPS + JSON" --> setup
    frontend -- "obtém o ID token" --> google
    auth -- "chaves públicas para validar o ID token" --> google
    prisma --> db
```

`/health` fica fora dos módulos e não depende do banco. O `ConfigModule` valida as variáveis de ambiente com Zod na inicialização.

## Caminho de uma requisição protegida

Exemplo: um administrador cria uma função (`POST /functions`).

```mermaid
sequenceDiagram
    participant C as Cliente
    participant H as Helmet, CORS e body parser
    participant J as JwtAuthGuard
    participant R as RolesGuard
    participant P as Pipes de validação
    participant S as FunctionsService
    participant DB as PostgreSQL

    C->>H: POST /functions + Bearer token
    H->>J: requisição
    J->>DB: o jti foi revogado?
    J->>R: payload do token
    R->>DB: perfil atual do usuário
    R->>P: ADMIN confirmado
    P->>S: DTO válido
    S->>DB: confere o type do bloco e grava
    DB-->>S: função criada
    S-->>C: 201
```

Uma falha em qualquer etapa interrompe o fluxo, e o `HttpExceptionFilter` responde `{ statusCode, message, error }`. Nas rotas `/auth/*`, o `ThrottlerGuard` limita as tentativas antes dos demais passos.

## Modelo de dados

A fonte da verdade é o [`schema.prisma`](../prisma/schema.prisma).

```mermaid
erDiagram
    users |o--o{ functions_catalog : "cadastra"
    users ||--o{ projects : "possui"

    users {
        int id PK
        string nome
        string email UK
        string senha_hash "nulo em conta só Google"
        string google_id UK "nulo em conta local"
        enum role "USER ou ADMIN"
        datetime criado_em
    }
    functions_catalog {
        int id PK
        string nome UK
        json parametros "opcional"
        string codigo_arduino
        json bloco_definicao "bloco Blockly"
        string descricao
        int criado_por FK "nulo se o usuário for removido"
    }
    projects {
        int id PK
        int usuario_id FK "apagado junto com o usuário"
        string nome
        string codigo_fonte
        json estado_blocos
        datetime criado_em
        datetime atualizado_em
    }
    revoked_tokens {
        string jti PK
        datetime expira_em
    }
```

## Decisões

| Decisão | Motivo e consequência |
|---|---|
| Monólito modular | Evita a complexidade de microsserviços e mantém fronteiras claras entre Auth, Functions e Projects. |
| Catálogo como dado | Cada função é um registro com código Arduino e bloco Blockly, então o admin cria funções sem novo deploy. O código não é interpretado. |
| Sem execução de código | Não há sandbox nem compilação, o que reduz a superfície de ataque. |
| Autenticação híbrida | Login local (bcrypt) e Google (ID token) emitem o mesmo JWT. O logout grava o `jti` em `revoked_tokens`; os registros expirados são limpos quando há requisições autenticadas. |
| Perfil lido do banco | Promover ou rebaixar um usuário vale na hora, sem novo login. |
| `type` de bloco único só na API | Não há índice no banco: duas gravações simultâneas poderiam repetir o `type`. O risco é aceito porque só administradores gravam. |
| Transformer raso no `ValidationPipe` | O `class-transformer` estourava a pilha com JSON muito aninhado. Por isso os DTOs não usam `@Type` nem `@ValidateNested`, e há um limite de profundidade (`MAX_BODY_DEPTH`). |
| Contrato escrito à mão | O [`openapi.yaml`](../openapi.yaml) é a única fonte do Swagger. Testes conferem rotas, autenticação, limites e respostas. |
| Limite de tentativas em memória | Vale por instância e zera quando a API reinicia. Atrás de um proxy, é preciso configurar `trust proxy` no deploy, ou todos os clientes dividem o IP do proxy. |
