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
- Entrada do cliente é validada com zod pelo `infra/validator.ts`
  (`parseJsonBody`, `validate`), que devolve `ValidationError` (400) com a
  mensagem em português. Id que não existe ou malformado responde
  `NotFoundError` (404).

Use `app/api/v1/status/route.ts` e `app/api/v1/boards/` como referência.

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
- Serviço externo (GitHub, Google) nunca é chamado de verdade nos testes: o
  endereço vem de variável de ambiente (`GITHUB_API_URL`, `GOOGLE_*_URL`,
  `GMAIL_API_URL`) e aponta para um serviço local em `tests/fakes/`, que sobe
  no `tests/global-setup.ts`. Os testes configuram o que ele responde pelo
  orchestrator (`setGitHubState`, `setGoogleState`).
- Os arquivos rodam em série (`fileParallelism: false`) porque compartilham o
  banco de testes. Quem parar o banco com `orchestrator.stopDatabase()` religa
  no `afterAll`.

## Banco

- Toda mudança de schema é uma migration em `infra/migrations/` (TypeScript,
  `node-pg-migrate`), com `up` e `down`. Nunca altere o banco à mão.
- A aplicação e as migrations leem a mesma `DATABASE_URL`.
- Arquivo enviado pelo usuário não vai para o banco: passa pelo
  `infra/storage.ts` (pasta `storage/` ou `BORD_STORAGE_DIR`) e o banco guarda
  só o índice. O tipo do arquivo é decidido pelo conteúdo, nunca pelo que o
  cliente declara.

## Segurança

- O bord não tem login e só atende a própria máquina: o servidor escuta em
  `127.0.0.1` e o `proxy.ts` (`infra/request-guard.ts`) barra `Host`
  desconhecido e alterações vindas de outro site. Não afrouxe essas checagens.
- Credencial de serviço externo só entra e sai pelo `models/connection.ts`,
  que cifra com `infra/encryption.ts`. Ela nunca vai para uma resposta da API,
  para o navegador ou para um log.

## Interface

- Páginas do painel ficam em `app/(panel)/`. Módulo novo entra em
  `modules/registry.ts`, que alimenta a navegação e o Início.
- Siga as skills em `.claude/skills/` (boas práticas de React da Vercel e
  diretrizes de interface) ao criar ou revisar componentes.
- Server Components por padrão; `"use client"` só no componente que precisa.
- Busca de dados no cliente com SWR e `lib/api-client.ts` (`fetchJson`,
  `sendJson`), que transforma o contrato de erro da API em `ApiError`.
- Filtro de lista mora na URL: use `components/ui/filter-link.tsx` e
  `components/ui/search-field.tsx`, como nas páginas do GitHub e do Gmail.
- Módulo que copia dados de uma conta externa segue o GitHub e o Gmail: o model
  tem `syncAll()`, a rota é `POST /api/v1/<serviço>/sync`, a tela sincroniza
  com `lib/use-auto-sync.ts` e mostra o resultado com
  `components/panel/sync-status.tsx`.
- Módulo novo também entra nos números do Início (`models/summary.ts`) e na
  busca global (`models/search.ts`, `components/search/global-search.tsx`).
