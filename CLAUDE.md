@AGENTS.md

# bord

Painel pessoal modular, inspirado no lifeboard. Next.js (App Router) + React +
TypeScript + Tailwind, com Postgres 19 no Docker. Textos de interface e
mensagens de erro em português; identificadores do código em inglês.

## Comandos

- `npm run dev`: sobe o Postgres, aplica as migrations e inicia o Next em http://localhost:3000
- `npm run migrations:create -- nome`: cria uma migration em `infra/migrations/`
- `npm test`: testes de integração, em banco e servidor próprios (portas 5433 e 3100)
- `npm run lint`: Prettier e ESLint
- `npm run typecheck`: `next typegen` e `tsc`
- `npm run ci`: tudo acima, na ordem; é o que o hook `pre-push` roda

Antes de dar uma tarefa por concluída, rode `npm run ci` e mostre a saída.

## Roteiro

O trabalho está dividido em marcos e issues em `docs/roadmap.md`. Ao concluir
uma issue, marque os itens e mude a situação dela para `Feito` no mesmo commit.

## Padrão da API

- Rotas sempre versionadas: `app/api/v1/<recurso>/route.ts`.
- A rota só orquestra. Regra de negócio e SQL ficam em `models/`.
- Os handlers saem de `controller.createRouter` (`infra/controller.ts`), que
  aplica o contrato de erro. Sem `try/catch` no handler só para formatar erro:
  deixe estourar. Use `try/catch` apenas para converter em uma classe mais
  específica de `infra/errors.ts`, sempre repassando `cause`.
- Erro novo vira classe em `infra/errors.ts`, estendendo `PublicError`.
- Handlers que leem o banco começam com `await connection()`, porque o projeto
  usa Cache Components e o build tentaria prerenderizar o `GET`.

Use `app/api/v1/status/route.ts` como referência.

## Testes

- Só integração, com Vitest: Postgres real, Next real, chamadas por HTTP. Nada
  de mock de banco, de `fetch` ou de dependência.
- Um arquivo por método HTTP, espelhando a rota:
  `tests/integration/api/v1/<recurso>/<método>.test.ts`.
- Quatro níveis de `describe`/`test`: método + rota, ator, cenário, caso.
- Cheque o status antes de ler o corpo. Para erro, compare o objeto inteiro com
  `toEqual`.
- Todo endpoint novo cobre o sucesso e ao menos um caminho de erro.
- Os testes têm banco e servidor só deles e nunca tocam nos dados de
  desenvolvimento. Use `orchestrator.webServerUrl` nas chamadas e
  `orchestrator.clearDatabase()` no `beforeAll` de quem grava dados.
- Variável de ambiente nova lida pela aplicação entra também em
  `tests/environment.ts`, senão o servidor de testes herda o `.env.local`.
- Os arquivos rodam em série (`fileParallelism: false`) porque compartilham o
  banco de testes. Quem parar o banco com `orchestrator.stopDatabase()` religa
  no `afterAll`.

## Banco

- Toda mudança de schema é uma migration em `infra/migrations/` (TypeScript,
  `node-pg-migrate`), com `up` e `down`. Nunca altere o banco à mão.
- A aplicação e as migrations leem a mesma `DATABASE_URL`.

## Interface

- Páginas do painel ficam em `app/(panel)/`. Módulo novo entra em
  `modules/registry.ts`, que alimenta a navegação e o Início.
- Siga as skills em `.claude/skills/` (boas práticas de React da Vercel e
  diretrizes de interface) ao criar ou revisar componentes.
- Server Components por padrão; `"use client"` só no componente que precisa.
- Busca de dados no cliente com SWR.
