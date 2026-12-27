# Credenciais do Google para o bord

Para ler o Gmail, o bord precisa de um "cliente OAuth" seu no Google Cloud. É
um cadastro gratuito, feito uma vez. Com ele, cada conta do Gmail é conectada
pelo botão **Conectar conta do Google**, em Conexões, com acesso só de leitura
(`gmail.readonly`).

Este passo a passo foi conferido na documentação do Google em 27/12/2026. Os
nomes dos menus mudam de tempos em tempos; se algo estiver diferente, as
fontes estão no fim da página. O fluxo ainda não foi exercitado com uma conta
de verdade: os testes do bord usam um serviço local que responde como o Google.

## Antes de começar: quantas contas do Gmail?

O Google oferece três "públicos" para o app, e a escolha é feita na criação:

| Público                       | Quem pode conectar                 | Autorização expira? | Tela de aviso             |
| ----------------------------- | ---------------------------------- | ------------------- | ------------------------- |
| **Personal**                  | Só a conta dona do projeto         | Não                 | Não                       |
| **External, em "Testing"**    | Até 100 contas listadas como teste | Sim, a cada 7 dias  | Sim                       |
| **External, "In production"** | Qualquer conta do Google           | Não                 | Sim, "app não verificado" |

- **Uma conta só:** use **Personal**. É o caminho mais simples. A escolha não
  pode ser desfeita: um projeto Personal não vira External depois.
- **Várias contas** (o objetivo do bord): use **External** e publique como
  **In production**. Na hora de conectar, o Google mostra o aviso de app não
  verificado; como o app é seu, siga em "Avançado" e continue. Sem publicar, as
  contas precisam ser reconectadas toda semana.

## 1. Criar o projeto e ativar a API do Gmail

1. Abra <https://console.cloud.google.com/> e crie um projeto (por exemplo,
   "bord").
2. Em **APIs e serviços → Biblioteca**, procure **Gmail API** e clique em
   **Ativar**.

## 2. Configurar a tela de consentimento

1. Vá em **Menu → Google Auth platform → Branding** e clique em **Get
   Started**.
2. **App Information:** nome do app (por exemplo, "bord") e o seu e-mail de
   suporte.
3. **Audience:** escolha **Personal** ou **External**, conforme a tabela acima.
4. **Contact Information:** o seu e-mail.
5. **Finish:** aceite a política de dados e clique em **Create**.
6. Em **Data Access → Add or Remove Scopes**, adicione
   `https://www.googleapis.com/auth/gmail.readonly` e salve.
7. Só para External: em **Audience**, clique em **Publish app** para sair de
   "Testing". Se preferir ficar em teste, adicione cada conta do Gmail em
   **Test users**.

## 3. Criar o cliente OAuth

1. Vá em **Menu → Google Auth platform → Clients** e clique em **Create
   Client**.
2. **Application type:** **Web application**.
3. Em **Authorized redirect URIs**, adicione os dois endereços:

   ```
   http://localhost:3000/api/v1/connections/google/callback
   http://127.0.0.1:3000/api/v1/connections/google/callback
   ```

   A página Conexões do bord mostra o endereço exato para copiar.

4. Clique em **Create** e copie o **Client ID** e o **Client secret** na hora:
   o segredo só é mostrado uma vez.

## 4. Colocar as credenciais no bord

No arquivo `.env.local`, na raiz do projeto (ele fica fora do Git):

```
GOOGLE_CLIENT_ID=o-id-do-cliente.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=o-segredo-do-cliente
```

Reinicie o `npm run dev`. Em **Conexões**, o botão **Conectar conta do Google**
passa a aparecer. Repita a conexão para cada conta do Gmail.

## O que o bord faz com esse acesso

- Lê a caixa de entrada: remetente, assunto, trecho, data e se foi lida. O
  corpo dos e-mails não é baixado.
- Guarda a autorização criptografada no banco local e a renova sozinho.
- Os trechos das conversas ficam no banco local, sem criptografia, como
  qualquer outro dado do painel.
- Não envia, não apaga e não marca nada: a permissão é só de leitura.

Para revogar, desconecte a conta em Conexões (o bord avisa o Google) ou remova
o acesso em <https://myaccount.google.com/permissions>.

## Fontes

- [Configurar a tela de consentimento](https://developers.google.com/workspace/guides/configure-oauth-consent)
- [Criar credenciais](https://developers.google.com/workspace/guides/create-credentials)
- [Público do app: Personal, Testing e In production](https://support.google.com/cloud/answer/15549945)
- [OAuth 2.0 para aplicativos de servidor web](https://developers.google.com/identity/protocols/oauth2/web-server)
