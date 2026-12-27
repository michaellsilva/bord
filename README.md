# bord

Painel pessoal modular para organizar a vida em um só lugar, inspirado nas
funcionalidades do [lifeboard](https://github.com/lucianodiisouza/lifeboard).

O projeto está no começo. Por enquanto existe só a base:

| Rota             | O que é                                           |
| ---------------- | ------------------------------------------------- |
| `/`              | Página "Em construção"                            |
| `/status`        | Página de status, atualizada a cada 2 segundos    |
| `/api/v1/status` | Endpoint que informa a situação do banco de dados |

## Requisitos

- Node.js 24.15 ou mais novo
- Docker com Docker Compose

## Como rodar

```bash
npm install
npm run dev
```

O `npm run dev` sobe o Postgres 19 no Docker, espera ele ficar saudável e inicia
o Next em <http://localhost:3000>.

As credenciais do banco local ficam em `.env.development`. O arquivo é
versionado porque só vale para o container de desenvolvimento; segredos reais
vão em `.env.local`, que o Git ignora.

## Scripts

| Script                      | O que faz                                           |
| --------------------------- | --------------------------------------------------- |
| `npm run dev`               | Sobe o banco e o Next em modo de desenvolvimento    |
| `npm test`                  | Roda os testes de integração                        |
| `npm run test:watch`        | Testes em modo watch                                |
| `npm run lint`              | Confere o Prettier e o ESLint no projeto inteiro    |
| `npm run lint:prettier:fix` | Formata o projeto inteiro                           |
| `npm run typecheck`         | Gera os tipos de rota do Next e roda o `tsc`        |
| `npm run ci`                | Lint, typecheck e testes: o CI completo, local      |
| `npm run services:up`       | Sobe só o Postgres                                  |
| `npm run services:stop`     | Para o Postgres, mantendo os dados                  |
| `npm run services:down`     | Remove o container (o volume com os dados continua) |

## Testes

Só há testes de integração, com Vitest: o Postgres roda de verdade no Docker, o
Next roda de verdade e os testes chamam os endpoints por HTTP. Nada é mockado.

```bash
npm test
npm test -- tests/integration/api/v1/status/get.test.ts
```

O `npm test` cuida do ambiente sozinho (`tests/global-setup.ts`): sobe o banco e
o `next dev` se não estiverem no ar e, no final, derruba só o que ele mesmo
subiu. Com o `npm run dev` aberto em outro terminal, os testes usam esse
servidor, e os logs dele aparecem nesse terminal.

Os arquivos espelham a rota, um por método HTTP:

```
app/api/v1/status/route.ts
  → tests/integration/api/v1/status/get.test.ts
  → tests/integration/api/v1/status/post.test.ts
```

## CI local

Não há pipeline remoto: os hooks do Husky fazem esse papel na sua máquina.

| Hook         | Quando       | O que roda                                               |
| ------------ | ------------ | -------------------------------------------------------- |
| `pre-commit` | `git commit` | Prettier e ESLint nos arquivos do commit (`lint-staged`) |
| `pre-push`   | `git push`   | `npm run ci`: lint, typecheck e testes de integração     |

O `pre-push` precisa do Docker rodando.

## Estrutura

```
app/                    Páginas e rotas (App Router)
  api/v1/<recurso>/     Endpoints da API, sempre versionados
infra/                  Banco, Docker Compose, erros e controller da API
models/                 Regras de negócio, fora das rotas
tests/                  Testes de integração e o orchestrator
.claude/skills/         Skills de agente da Vercel (vercel-labs/agent-skills)
```

## Padrão da API

Toda rota fica em `app/api/v1/<recurso>/route.ts` e é montada pelo
`controller.createRouter`:

```ts
export const { GET, POST, PUT, PATCH, DELETE, OPTIONS } =
  controller.createRouter({ GET: getHandler });
```

Isso garante o mesmo contrato de erro em todos os endpoints:

```json
{
  "name": "ServiceError",
  "message": "Erro na conexão com o Banco de Dados.",
  "action": "Verifique se o serviço está disponível.",
  "status_code": 503
}
```

| Situação                         | Resposta                    |
| -------------------------------- | --------------------------- |
| Método que a rota não implementa | 405 `MethodNotAllowedError` |
| Dependência externa fora do ar   | 503 `ServiceError`          |
| Qualquer erro não previsto       | 500 `InternalServerError`   |

As classes de erro ficam em `infra/errors.ts`.
