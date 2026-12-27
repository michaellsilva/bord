# bord

Painel pessoal modular para organizar a vida em um só lugar, inspirado nas
funcionalidades do [lifeboard](https://github.com/lucianodiisouza/lifeboard).

A ideia é juntar o que hoje fica espalhado: as issues do GitHub, as caixas de
entrada do Gmail e quadros livres, no estilo do Miro, para desenhar e colar
imagens. O plano completo, com marcos, issues e tamanhos, está em
[docs/roadmap.md](docs/roadmap.md).

Os quadros já funcionam: dá para criar, desenhar e colar imagens, e tudo é salvo
sozinho. O GitHub também: depois de conectar a conta, as issues e os pull
requests abertos aparecem no painel e são sincronizados a cada 5 minutos
enquanto ele está aberto. O Gmail funciona do mesmo jeito: as caixas de entrada
das contas conectadas aparecem reunidas, com as não lidas primeiro, e cada
conversa abre no Gmail. O Início mostra os números do momento e a
busca (botão na navegação ou `Ctrl+K`) procura em quadros, issues e e-mails de
uma vez.

| Rota              | O que é                                                    |
| ----------------- | ---------------------------------------------------------- |
| `/`               | Início: os números do momento e um cartão por módulo       |
| `/boards`         | Lista de quadros                                           |
| `/boards/[id]`    | Um quadro, com salvamento automático                       |
| `/github`         | Issues e pull requests abertos que envolvem você           |
| `/gmail`          | Caixas de entrada do Gmail, reunidas                       |
| `/connections`    | Contas conectadas (GitHub e Google)                        |
| `/status`         | Página de status, atualizada a cada 2 segundos             |
| `/api/v1/status`  | Endpoint que informa a situação do banco de dados          |
| `/api/v1/boards`  | API dos quadros e das imagens deles                        |
| `/api/v1/github`  | Issues guardadas (`/issues`) e sincronização (`/sync`)     |
| `/api/v1/gmail`   | Conversas guardadas (`/threads`) e sincronização (`/sync`) |
| `/api/v1/summary` | Os números do Início: issues, e-mails não lidos e quadros  |
| `/api/v1/search`  | Busca em quadros, issues e e-mails (`?q=`)                 |

## Requisitos

- Node.js 26 (LTS). A versão está fixada no `package.json`, lido pelo CI, e no
  `.nvmrc`: com o nvm, rode `nvm install` na raiz do projeto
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
| `npm run test:watch`                | Testes de integração em modo watch                  |
| `npm run test:e2e`                  | Roda os testes E2E em um navegador real             |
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

Há duas suítes, e nenhuma usa mock (o ESLint bloqueia): o Postgres roda de
verdade no Docker e o Next roda de verdade. Só o GitHub e o Google são trocados
por serviços locais, em `tests/fakes/`.

| Suíte      | Ferramenta | O que faz                                          | Onde                 |
| ---------- | ---------- | -------------------------------------------------- | -------------------- |
| Integração | Vitest     | Chama os endpoints por HTTP                        | `tests/integration/` |
| E2E        | Playwright | Usa o bord pelo navegador, com o build de produção | `tests/e2e/`         |

```bash
npm test
npm test -- tests/integration/api/v1/status/get.test.ts

npx playwright install chromium   # só na primeira vez
npm run test:e2e
npm run test:e2e -- boards --headed
```

Cada suíte monta um ambiente só dela (`tests/global-setup.ts`) e o derruba no
final: Postgres, servidor e portas próprios (`tests/environment.ts`), com as
migrations aplicadas do zero. Nenhuma usa o banco nem o servidor de
desenvolvimento, então podem rodar com o `npm run dev` aberto e apagar dados à
vontade.

Quando um teste E2E falha, o Playwright guarda o rastro em `test-results/`. No
CI, ele fica anexado à execução.

Os arquivos de integração espelham a rota, um por método HTTP:

```
app/api/v1/status/route.ts
  → tests/integration/api/v1/status/get.test.ts
  → tests/integration/api/v1/status/post.test.ts
```

## CI

O GitHub Actions (`.github/workflows/ci.yaml`) roda lint, typecheck, testes de
integração e testes E2E, em paralelo, em todo pull request e nos pushes para
`main` e `preview`. Os testes sobem o mesmo Postgres em Docker usado localmente e não
precisam de nenhum segredo.

Antes disso, os hooks do Husky fazem as mesmas checagens na sua máquina:

| Hook         | Quando       | O que roda                                               |
| ------------ | ------------ | -------------------------------------------------------- |
| `pre-commit` | `git commit` | Prettier e ESLint nos arquivos do commit (`lint-staged`) |
| `pre-push`   | `git push`   | `npm run ci`: lint, typecheck, integração e E2E          |

O `pre-push` precisa do Docker rodando e do navegador do Playwright instalado.

## Só na sua máquina

O bord guarda dados pessoais e ainda não tem login, então só atende a própria
máquina:

- `npm run dev` e `npm start` escutam apenas em `127.0.0.1`.
- O `proxy.ts` recusa (403) o que chega com um `Host` desconhecido e as
  alterações que não partem da própria interface. Isso impede que um site
  aberto em outra aba leia ou altere o painel. Para liberar outro endereço,
  liste-o em `BORD_ALLOWED_HOSTS` no `.env.local`, separado por vírgulas.
- Os acessos das contas conectadas são cifrados com AES-256-GCM antes de ir
  para o banco. A chave (`BORD_SECRET_KEY`) é criada no `.env.local` na
  primeira vez que você roda `npm run dev`; o arquivo fica fora do Git.

Se a `BORD_SECRET_KEY` for perdida, basta conectar as contas de novo.

## Contas conectadas

- **GitHub:** cole um token de acesso pessoal em Conexões. O passo a passo está
  em [docs/github-token.md](docs/github-token.md).
- **Google (Gmail):** crie um cliente OAuth no Google Cloud e coloque o ID e o
  segredo no `.env.local`, seguindo
  [docs/google-credentials.md](docs/google-credentials.md).

## Onde ficam os dados

- **Banco:** no volume Docker `bord_database-data` (quadros, índices das
  imagens, contas conectadas e as cópias das issues e dos e-mails; dos e-mails
  fica só remetente, assunto e trecho, nunca o corpo). `npm run services:down` remove os containers, mas mantém o volume.
- **Imagens dos quadros:** na pasta `storage/`, na raiz do projeto. Para usar
  outro lugar, defina `BORD_STORAGE_DIR` no `.env.local`.

- **Chave de criptografia:** no `.env.local`.

Um backup completo precisa das três coisas.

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
tests/                  Testes de integração e E2E, e o orchestrator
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
