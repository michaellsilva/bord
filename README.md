# bord

Painel pessoal modular para organizar a vida em um só lugar, inspirado nas
funcionalidades do [lifeboard](https://github.com/lucianodiisouza/lifeboard).

A ideia é juntar o que hoje fica espalhado: as issues do GitHub, as caixas de
entrada do Gmail e quadros livres, no estilo do Miro, para desenhar e colar
imagens. O plano completo, com marcos, issues e tamanhos, está em
[docs/roadmap.md](docs/roadmap.md).

Os quadros já funcionam: dá para criar, desenhar e colar imagens, e tudo é salvo
sozinho. GitHub e Gmail ainda estão em construção.

| Rota             | O que é                                           |
| ---------------- | ------------------------------------------------- |
| `/`              | Início do painel, com um cartão por módulo        |
| `/boards`        | Lista de quadros                                  |
| `/boards/[id]`   | Um quadro, com salvamento automático              |
| `/github`        | Issues do GitHub (em construção)                  |
| `/gmail`         | Caixas de entrada do Gmail (em construção)        |
| `/status`        | Página de status, atualizada a cada 2 segundos    |
| `/api/v1/status` | Endpoint que informa a situação do banco de dados |
| `/api/v1/boards` | API dos quadros e das imagens deles               |

## Requisitos

- Node.js 24.15 ou mais novo
- Docker com Docker Compose

## Como rodar

```bash
npm install
npm run dev
```

O `npm run dev` sobe o Postgres 19 no Docker, espera ele ficar saudável, aplica
as migrations pendentes e inicia o Next em <http://localhost:3000>.

As credenciais do banco local ficam em `.env.development`. O arquivo é
versionado porque só vale para o container de desenvolvimento; segredos reais
vão em `.env.local`, que o Git ignora.

## Scripts

| Script                              | O que faz                                           |
| ----------------------------------- | --------------------------------------------------- |
| `npm run dev`                       | Sobe o banco e o Next em modo de desenvolvimento    |
| `npm test`                          | Roda os testes de integração                        |
| `npm run test:watch`                | Testes em modo watch                                |
| `npm run lint`                      | Confere o Prettier e o ESLint no projeto inteiro    |
| `npm run lint:prettier:fix`         | Formata o projeto inteiro                           |
| `npm run typecheck`                 | Gera os tipos de rota do Next e roda o `tsc`        |
| `npm run ci`                        | Lint, typecheck e testes: o CI completo, local      |
| `npm run migrations:create -- nome` | Cria um arquivo de migration em `infra/migrations/` |
| `npm run migrations:up`             | Aplica as migrations pendentes                      |
| `npm run services:up`               | Sobe só o Postgres                                  |
| `npm run services:stop`             | Para o Postgres, mantendo os dados                  |
| `npm run services:down`             | Remove o container (o volume com os dados continua) |

## Testes

Só há testes de integração, com Vitest: o Postgres roda de verdade no Docker, o
Next roda de verdade e os testes chamam os endpoints por HTTP. Nada é mockado.

```bash
npm test
npm test -- tests/integration/api/v1/status/get.test.ts
```

O `npm test` monta um ambiente só dele (`tests/global-setup.ts`) e o derruba no
final: um Postgres próprio, na porta 5433, com as migrations aplicadas do zero,
e um `next dev` próprio, na porta 3100. Ele nunca usa o banco nem o servidor de
desenvolvimento, então pode rodar com o `npm run dev` aberto e pode apagar dados
à vontade.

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

## Onde ficam os dados

- **Banco:** no volume Docker `bord_database-data` (quadros e os índices das
  imagens). `npm run services:down` remove os containers, mas mantém o volume.
- **Imagens dos quadros:** na pasta `storage/`, na raiz do projeto. Para usar
  outro lugar, defina `BORD_STORAGE_DIR` no `.env.local`.

Um backup completo precisa das duas coisas.

## Estrutura

```
app/                    Páginas e rotas (App Router)
  (panel)/              Páginas que ficam dentro da navegação do painel
  api/v1/<recurso>/     Endpoints da API, sempre versionados
components/             Componentes de interface compartilhados
lib/                    Utilitários do navegador (chamadas à API, formatação)
modules/registry.ts     Lista dos módulos: alimenta a navegação e o Início
models/                 Regras de negócio, fora das rotas
infra/                  Banco, migrations, Docker Compose, erros, controller,
                        validação e armazenamento de arquivos
storage/                Imagens dos quadros (fora do Git; criada sob demanda)
tests/                  Testes de integração e o orchestrator
docs/roadmap.md         Marcos e issues do projeto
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
| Dados inválidos na requisição    | 400 `ValidationError`       |
| Recurso que não existe           | 404 `NotFoundError`         |
| Método que a rota não implementa | 405 `MethodNotAllowedError` |
| Dependência externa fora do ar   | 503 `ServiceError`          |
| Qualquer erro não previsto       | 500 `InternalServerError`   |

As classes de erro ficam em `infra/errors.ts`.
