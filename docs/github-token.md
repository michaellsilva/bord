# Token do GitHub para o bord

O bord lê as suas issues e pull requests com um token de acesso pessoal. Ele só
faz leitura (`GET /user` e `GET /issues`): nunca cria nem altera nada no GitHub.

O token é colado em **Conexões**, validado na hora e guardado criptografado no
banco local. Ele não volta para o navegador e não aparece em log.

## Qual tipo de token criar

|                       | Token clássico                                    | Token de granularidade fina                       |
| --------------------- | ------------------------------------------------- | ------------------------------------------------- |
| Alcance               | Tudo o que o seu usuário acessa, de uma vez       | Um dono por token (você ou uma organização)       |
| Repositórios privados | Exige o escopo `repo`, que também permite escrita | Permissões "Read-only", só leitura                |
| Organizações com SSO  | Precisa autorizar o token em "Configure SSO"      | A organização pode exigir aprovação               |
| Situação no bord      | Testado contra o serviço local dos testes         | Idem; ainda não conferido com um token de verdade |

Para ver as issues de todas as organizações em um só lugar, o token clássico é
o caminho mais simples. O preço é o escopo `repo`, que é mais amplo do que o
bord precisa. Se você só quer os repositórios de um dono e prefere o mínimo de
permissão, use o de granularidade fina.

O bord guarda um token por conta do GitHub: conectar a mesma conta de novo
substitui o token anterior.

## Token clássico

1. Abra <https://github.com/settings/tokens> e escolha **Generate new token
   (classic)**.
2. Dê um nome (por exemplo, "bord") e escolha uma validade.
3. Marque o escopo **`repo`** para incluir repositórios privados. Sem nenhum
   escopo, o token enxerga só os públicos.
4. Gere o token e copie (ele começa com `ghp_`).
5. Se alguma organização usa SSO, clique em **Configure SSO** ao lado do token
   e autorize a organização.

## Token de granularidade fina

1. Abra <https://github.com/settings/personal-access-tokens> e escolha
   **Generate new token**.
2. Em **Resource owner**, escolha você ou a organização.
3. Em **Repository access**, escolha **All repositories**.
4. Em **Permissions → Repository permissions**, marque **Issues** e **Pull
   requests** como **Read-only** ("Metadata" entra sozinha).
5. Gere o token e copie (ele começa com `github_pat_`).

## Depois de conectar

- Token sem o escopo `repo` aparece com um aviso em Conexões.
- Quando o token tem validade, a data aparece em Conexões. Ao expirar, a conta
  passa a "Com erro"; basta colar um token novo.
- Para revogar o acesso, apague o token no GitHub e desconecte a conta no bord.
