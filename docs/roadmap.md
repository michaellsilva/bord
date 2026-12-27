# Roteiro do bord

O bord existe para reunir em um só lugar o que hoje está espalhado: as issues do
GitHub, as caixas de entrada do Gmail e um quadro livre, no estilo do Miro, para
desenhar e colar imagens.

Este documento divide o trabalho em marcos e issues, com tamanho e dependências.
Enquanto o projeto for só local, ele faz o papel das issues do GitHub: cada
issue daqui pode virar uma issue de verdade quando houver repositório remoto.

## Como ler

**Tamanho** é relativo, não é prazo:

| Tamanho | O que significa                                                     |
| ------- | ------------------------------------------------------------------- |
| P       | Uma tela ou um endpoint, sem serviço externo                        |
| M       | Uma fatia completa: banco, API, tela e testes                       |
| G       | Fatia com serviço externo e incerteza (OAuth, sincronização, cotas) |

Como referência, montar a base do projeto (status, testes e CI local) foi um M.

**Situação** de cada issue: `A fazer`, `Fazendo` ou `Feito`.

## Resumo

| Marco | Entrega                                   | Issues  | Tamanhos   | Precisa de você                              |
| ----- | ----------------------------------------- | ------- | ---------- | -------------------------------------------- |
| M0    | Fundação: status, testes, CI local        | —       | —          | Feito                                        |
| M1    | Base do painel: migrations e navegação    | #1, #2  | P, M       | Feito                                        |
| M2    | Quadros no estilo do Miro                 | #3–#6   | M, M, M, P | Feito (D1: Excalidraw)                       |
| M3    | GitHub: suas issues                       | #7–#10  | M, P, M, M | Feito; falta colar o seu token               |
| M4    | Gmail: suas caixas de entrada             | #11–#14 | P, G, G, M | Feito; falta você criar as credenciais (#11) |
| M5    | Tudo em um só lugar: resumo e busca       | #15–#16 | M, M       | Feito; D3 continua em aberto                 |
| M6    | Fora do localhost: login, backup e deploy | —       | A estimar  | Decidir quando publicar                      |

São 16 issues até o M5: 4 pequenas, 10 médias e 2 grandes.

Do M1 ao M5 está tudo implementado, com testes. O que ainda depende de você:

1. **GitHub:** criar um token e colar em Conexões
   ([docs/github-token.md](github-token.md)).
2. **Gmail:** criar o cliente OAuth no Google Cloud e pôr as credenciais no
   `.env.local` ([docs/google-credentials.md](google-credentials.md), issue
   #11), depois conectar as contas em Conexões.
3. **Conferir com as contas de verdade:** as duas integrações foram testadas
   contra serviços locais que imitam o GitHub e o Google, não contra os
   serviços reais. As notas das issues #8 e #14 dizem o que olhar.
4. **Decisões:** confirmar a D1 (Excalidraw) e a D2 (API do Gmail), adotadas
   pelas recomendações, e responder a D3 (o que mais entra no painel).

## Decisões em aberto

### D1. Motor do quadro

Construir um quadro infinito do zero é um projeto à parte. As duas bibliotecas
maduras para React:

|                    | Excalidraw                        | tldraw                                                                            |
| ------------------ | --------------------------------- | --------------------------------------------------------------------------------- |
| Licença            | MIT, sem restrição                | Própria: exige chave de licença em produção                                       |
| Uso em `localhost` | Livre                             | Livre, sem chave                                                                  |
| Uso em um domínio  | Livre                             | Licença hobby (não comercial, com marca d'água, sujeita a aprovação) ou comercial |
| Aparência          | Traço de desenho à mão, ajustável | A mais parecida com o Miro                                                        |
| Colar imagens      | Sim                               | Sim                                                                               |

**Recomendação: Excalidraw.** Atende ao que foi pedido (desenhar e colar
imagens) e não cria dependência de licença no dia em que o bord sair do
`localhost`. Se a prioridade for ficar o mais parecido possível com o Miro, o
tldraw é a alternativa. Fontes:
[licença do tldraw](https://tldraw.dev/sdk-features/license-key) e
[licença hobby](https://tldraw.dev/get-a-license/hobby).

**Situação: adotado o Excalidraw.** O M2 foi construído com ele, seguindo a
recomendação acima, sem a sua confirmação. Trocar pelo tldraw depois significa
refazer o editor (#3 a #5); a lista, a API e o armazenamento das imagens seriam
reaproveitados.

### D2. Como ler o Gmail

|               | API do Gmail com OAuth                          | IMAP com senha de app                   |
| ------------- | ----------------------------------------------- | --------------------------------------- |
| Configuração  | Projeto no Google Cloud e tela de consentimento | Senha de app por conta (exige 2 etapas) |
| Várias contas | Sim, um consentimento por conta                 | Sim, uma senha por conta                |
| Recursos      | Conversas, marcadores, não lidas, link direto   | Mensagens e pastas                      |
| Segurança     | Acesso só de leitura, revogável por conta       | A senha dá acesso total à caixa         |

**Recomendação: API do Gmail com OAuth**, com acesso só de leitura. Um ponto de
atenção: enquanto o app do Google Cloud estiver em modo "Teste", a autorização
expira a cada 7 dias; é preciso publicá-lo como "Em produção" (para uso pessoal
não é exigida a verificação do Google). Fontes:
[público do app](https://support.google.com/cloud/answer/15549945) e
[escopos restritos](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).

**Situação: adotada a API do Gmail com OAuth**, só leitura (`gmail.readonly`),
seguindo a recomendação acima, sem a sua confirmação. Se preferir IMAP, as
issues #12 e #13 teriam de ser refeitas; a página (#14) seria reaproveitada.

### D3. O que mais entra

O pedido cobre GitHub, Gmail e quadros. "Organizar tudo que faço hoje" pode
incluir mais coisas (tarefas, anotações, agenda, finanças). Vale listar o que
você usa no dia a dia para decidir o que entra depois do M4. Nada disso está
estimado aqui.

## M1. Base do painel

O que os três módulos precisam para existir.

### #1 Migrations do banco

- **Tamanho:** P
- **Depende de:** nada
- **Situação:** Feito

Hoje o banco não tem nenhuma tabela. Quadros, conexões e caches precisam de um
jeito versionado de criar e alterar o schema.

- [x] Migrations em `infra/migrations/`, aplicadas com `node-pg-migrate`
- [x] `npm run migrations:create` e `npm run migrations:up`
- [x] `npm run dev` aplica as migrations pendentes antes de subir o Next
- [x] O setup dos testes aplica as migrations pendentes

### #2 Casca do painel

- **Tamanho:** M
- **Depende de:** nada
- **Situação:** Feito

A navegação que junta os módulos. A página inicial deixa de ser só "Em
construção" e passa a ser o painel.

- [x] Navegação entre Início, Quadros, GitHub e Gmail, com link para o Status
- [x] Lista única de módulos (nome, rota, ícone, descrição) que alimenta a
      navegação e a página inicial
- [x] Início com um cartão por módulo; módulo que ainda não existe aparece como
      "Em construção"
- [x] Funciona no celular e no desktop, no tema claro e no escuro, e pelo
      teclado

## M2. Quadros

Um quadro infinito para desenhar e colar imagens. Depende da decisão D1.

### #3 Quadro funcionando na tela

- **Tamanho:** M
- **Depende de:** #2, D1
- **Situação:** Feito

- [x] Página de um quadro com desenho livre, formas, texto, setas, zoom e
      arrastar
- [x] Desfazer e refazer
- [x] A biblioteca do quadro só é carregada nessa página

### #4 Salvar quadros no banco

- **Tamanho:** M
- **Depende de:** #1, #3
- **Situação:** Feito

- [x] Tabela `boards`
- [x] `GET` e `POST /api/v1/boards`; `GET`, `PATCH` e `DELETE /api/v1/boards/[id]`
- [x] Salvamento automático, com indicação de "Salvando…" e "Salvo"
- [x] Recarregar a página mantém o desenho
- [x] Testes de integração de cada endpoint, incluindo quadro inexistente (404)
      e dados inválidos (400)

### #5 Imagens com copiar e colar

- **Tamanho:** M
- **Depende de:** #4
- **Situação:** Feito

- [x] Colar (Ctrl+V) e arrastar imagens para o quadro
- [x] Upload em `PUT /api/v1/boards/[id]/assets/[fileId]`; arquivos em
      `storage/`, fora do Git, com os metadados no banco
- [x] Limite de 10 MB e tipos aceitos (PNG, JPEG, GIF, WebP, AVIF e SVG),
      reconhecidos pelo conteúdo, com erro claro
- [x] A imagem continua no quadro depois de recarregar
- [x] Testes de integração do upload

### #6 Lista de quadros

- **Tamanho:** P
- **Depende de:** #4
- **Situação:** Feito

- [x] Página com os quadros, do mais recente para o mais antigo
- [x] Criar, renomear e excluir (com confirmação)
- [x] Cartão no Início com os quadros recentes

## M3. GitHub

As issues do seu usuário, sem abrir o GitHub.

### #7 Cofre de conexões

- **Tamanho:** M
- **Depende de:** #1
- **Situação:** Feito

Lugar seguro para guardar o token do GitHub e, depois, as autorizações do
Google.

- [x] Tabela `connections`, com as credenciais criptografadas (AES-256-GCM)
- [x] Chave de criptografia em `.env.local`, fora do Git
- [x] Página "Conexões" para conectar e desconectar contas
- [x] O token nunca volta para o navegador nem aparece em log
- [x] Servidor de desenvolvimento acessível só pela própria máquina
      (`127.0.0.1`), já que o painel passa a mostrar dados pessoais

### #8 Conectar o GitHub

- **Tamanho:** P
- **Depende de:** #7
- **Precisa de você:** criar um token de acesso pessoal
- **Situação:** Feito

- [x] Informar o token na página "Conexões"; o bord valida e mostra o usuário
      conectado
- [x] Token inválido ou sem permissão recebe erro claro
- [x] Passo a passo para criar o token em [github-token.md](github-token.md):
      o clássico cobre todas as organizações, mas pede o escopo `repo`; o de
      granularidade fina é só leitura e vale para um dono por token

Falta conferir com um token de verdade: os testes usam um serviço local que
responde como a API do GitHub. Contra o GitHub real só foi exercitado o caminho
do token inválido.

### #9 Buscar e guardar as issues

- **Tamanho:** M
- **Depende de:** #8
- **Situação:** Feito

- [x] Issues abertas atribuídas a você, criadas por você e que mencionam você
- [x] Pull requests separados das issues (a API do GitHub devolve os dois
      juntos)
- [x] Cópia local em `github_issues`, para o painel abrir rápido
- [x] Sincronização sob demanda em `POST /api/v1/github/sync`, respeitando
      paginação e limite de requisições; issue fechada sai da cópia local
- [x] Testes de integração contra um serviço local que responde como a API do
      GitHub, apontado por variável de ambiente (sem mock dentro do código)

### #10 Página e cartão do GitHub

- **Tamanho:** M
- **Depende de:** #9
- **Situação:** Feito

- [x] Abas "Atribuídas a mim", "Criadas por mim" e "Menções"
- [x] Filtro por repositório e busca por título, refletidos na URL
- [x] Cada issue abre no GitHub
- [x] Sincronização automática enquanto o painel está aberto e botão para
      sincronizar na hora
- [x] Cartão no Início com a contagem e as mais recentes

## M4. Gmail

Suas caixas de entrada, de várias contas, em uma só. Depende da decisão D2; as
issues abaixo consideram a API do Gmail com OAuth.

### #11 Credenciais do Google

- **Tamanho:** P
- **Depende de:** D2
- **Precisa de você:** feito por você no Google Cloud, seguindo
  [google-credentials.md](google-credentials.md)
- **Situação:** Guia pronto; falta você executar

- [ ] Projeto no Google Cloud com a API do Gmail ativada
- [ ] Tela de consentimento e cliente OAuth do tipo "Web"
- [ ] Público do app: "Personal" (uma conta só) ou "External" publicado como
      "In production" (várias contas), para a autorização não expirar em 7 dias
- [ ] ID e segredo do cliente em `.env.local`

O modo "Personal" não existia quando este roteiro foi escrito: ele dispensa a
verificação e a expiração de 7 dias, mas só aceita a conta dona do projeto.

### #12 Conectar contas do Gmail

- **Tamanho:** G
- **Depende de:** #7, #11
- **Situação:** Feito

- [x] Botão "Conectar conta do Google" que leva ao consentimento e volta ao bord
- [x] Acesso só de leitura (`gmail.readonly`)
- [x] Várias contas conectadas ao mesmo tempo
- [x] Autorização guardada no cofre e renovada sozinha
- [x] Conta revogada no Google aparece como "Reconectar", sem quebrar o painel

### #13 Buscar e guardar os e-mails

- **Tamanho:** G
- **Depende de:** #12
- **Situação:** Feito

- [x] Conversas da caixa de entrada de cada conta: remetente, assunto, trecho,
      data e se foi lida
- [x] Cópia local, para o painel abrir rápido
- [x] Sincronização manual (`POST /api/v1/gmail/sync`), respeitando as cotas da
      API: só as 50 conversas mais recentes de cada conta, baixando de novo
      apenas as que mudaram, cinco por vez
- [x] Sincronização automática a cada 5 minutos, enquanto o painel está aberto
      (entrou com a página, na #14)
- [x] Testes de integração contra um serviço local que responde como a API do
      Gmail

### #14 Página e cartão do Gmail

- **Tamanho:** M
- **Depende de:** #13
- **Situação:** Feito

- [x] Caixa unificada, com filtro por conta e não lidas primeiro
- [x] Cada conversa abre no Gmail, na conta certa
- [x] Cartão no Início com as não lidas por conta
- [x] Nesta versão o corpo do e-mail não é exibido, só o trecho

Fica para depois: marcar como lido e arquivar pelo bord (exige permissão de
escrita, `gmail.modify`).

Ainda não foi testado com uma conta do Google de verdade: tudo foi conferido
contra o serviço local dos testes. Ao conectar a primeira conta, vale conferir
se o link de cada conversa abre no Gmail na conta certa (o endereço usado é
`https://mail.google.com/mail/?authuser=<e-mail>#all/<id da conversa>`).

## M5. Tudo em um só lugar

### #15 Início com o resumo do dia

- **Tamanho:** M
- **Depende de:** #6, #10, #14
- **Situação:** Feito

- [x] Issues atribuídas, e-mails não lidos e quadros recentes na mesma tela
- [x] Os números se atualizam sozinhos

### #16 Busca global

- **Tamanho:** M
- **Depende de:** #6, #10, #14
- **Situação:** Feito

- [x] Atalho Ctrl+K
- [x] Busca em quadros (nome), issues (título e repositório) e e-mails (assunto
      e remetente)

A busca compara o texto como foi digitado, sem diferenciar maiúsculas. Fica para
depois: ignorar acentos ("reuniao" achar "Reunião"), com a extensão `unaccent`
do Postgres.

## M6. Fora do localhost

Só quando você quiser acessar o bord de outro aparelho ou publicá-lo. Ainda sem
estimativa detalhada:

- Login de usuário único e sessões (obrigatório antes de qualquer publicação)
- Backup do banco e da pasta `storage/`
- Imagem Docker e deploy
- Repositório remoto no GitHub
