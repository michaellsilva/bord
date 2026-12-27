# bord

Painel pessoal modular: reúne em um só lugar o que fica espalhado em outros
serviços. Next.js (App Router), React, TypeScript, Tailwind e Postgres.

Interface, mensagens de erro e documentação em português; código, nomes e
descrições de teste em inglês. Versões e scripts estão no `package.json`, a
visão geral no `README.md` e o planejamento em `docs/roadmap.md`.

## Fluxo de trabalho (GitHub Flow)

A `main` está sempre pronta para produção e só muda por pull request.

1. Parta sempre da `main` atualizada:
   `git switch main && git pull --ff-only && git switch -c <tipo>/<descricao>`.
2. Faça commits pequenos, no padrão Conventional Commits.
3. Envie a branch e abra um pull request para a `main`.
4. Só faça o merge com todas as verificações do CI passando.
5. Depois do merge, apague a branch remota e a local e atualize a `main`:
   `git push origin --delete <branch>`, `git switch main`,
   `git pull --ff-only` e `git branch -d <branch>`.

A branch `preview` é a exceção: é fixa, ligada ao ambiente de preview, e não
deve ser apagada.

## Antes de concluir

- Rode `npm run ci` (lint, tipos e testes) e mostre o resultado.
- Ao concluir um item do roadmap, atualize a situação dele no mesmo commit.
- Se a mudança afeta como o projeto é usado ou configurado, atualize o README.

## Arquitetura

- `app/`: páginas e rotas. A rota só orquestra.
- `models/`: regras de negócio e SQL.
- `infra/`: banco, migrations, erros, validação, criptografia e arquivos.
- `modules/registry.ts`: lista dos módulos do painel.
- `components/` e `lib/`: interface e utilitários do navegador.

Antes de criar algo novo, siga o exemplo equivalente que já existe no código.

## API

- Rotas versionadas: `app/api/v1/<recurso>/route.ts`, montadas pelo
  `controller.createRouter`, que aplica o contrato de erro.
- Não use `try/catch` no handler só para formatar erro: deixe estourar. Capture
  apenas para converter em um erro mais específico, repassando `cause`.
- Erro novo é uma classe em `infra/errors.ts`, estendendo `PublicError`.
- Valide toda entrada do cliente com `infra/validator.ts`. Entrada inválida
  responde 400; recurso inexistente ou id malformado, 404.
- Handler que lê o banco começa com `await connection()`, para não ser
  prerenderizado no build.

## Testes

- Só testes de integração e E2E, com banco, servidor e chamadas reais. Nada de
  mock de banco, de `fetch` ou de dependência: o ESLint bloqueia.
- Todo teste executa ao menos um `expect`.
- As suítes têm banco e servidor próprios e nunca tocam nos dados de
  desenvolvimento. Os testes de cada uma rodam em série porque dividem o mesmo
  banco.
- Serviço externo nunca é chamado de verdade: o endereço vem de variável de
  ambiente e aponta para um serviço local em `tests/fakes/`.
- Variável de ambiente nova lida pela aplicação entra também em
  `tests/environment.ts`.

### Integração (`tests/integration/`)

- Um arquivo por método HTTP, espelhando a rota, com quatro níveis: método e
  rota, ator, cenário e caso.
- Todo endpoint cobre o sucesso e ao menos um caminho de erro. Cheque o status
  antes do corpo e compare o objeto de erro inteiro.

### E2E (`tests/e2e/`)

- Percorrem o fluxo do usuário em um navegador real, contra o build de produção.
- Toda funcionalidade com tela tem o fluxo principal coberto por ao menos um
  teste E2E.
- Encontre os elementos pelo que o usuário percebe (papel, rótulo, texto) e
  confira o que ele vê. Detalhes de resposta e de erro da API ficam na
  integração.

## Dados

- Toda mudança de schema é uma migration em `infra/migrations/`, com `up` e
  `down`. Nunca altere o banco à mão.
- Cada ambiente (desenvolvimento, testes, preview e produção) tem o seu banco e
  a sua chave de criptografia. Nunca os compartilhe.
- Arquivo enviado pelo usuário passa pelo `infra/storage.ts`; o banco guarda só
  o índice. O tipo é decidido pelo conteúdo, nunca pelo que o cliente declara.

## Segurança

- O bord guarda dados pessoais e não tem login próprio: nunca o deixe acessível
  sem uma barreira. Localmente ele só escuta em `127.0.0.1`; publicado, todos os
  endereços exigem autenticação da hospedagem.
- Não afrouxe as checagens de `Host` e de origem (`proxy.ts` e
  `infra/request-guard.ts`).
- Credencial de serviço externo só entra e sai pelo `models/connection.ts`, que a
  cifra. Ela nunca vai para uma resposta da API, para o navegador ou para um log.
- Segredos ficam em variáveis de ambiente, nunca no Git.

## Interface

- Server Components por padrão; `"use client"` só no componente que precisa.
- Siga as skills em `.claude/skills/` ao criar ou revisar componentes.
- Busca de dados no navegador com SWR e `lib/api-client.ts`.
- Filtro de lista mora na URL.
- Módulo novo entra em `modules/registry.ts`, nos números do Início
  (`models/summary.ts`) e na busca global (`models/search.ts`).
- Módulo que copia dados de uma conta externa segue o padrão dos que já existem:
  o model tem `syncAll()`, a rota é `POST /api/v1/<serviço>/sync` e a tela
  sincroniza sozinha.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
