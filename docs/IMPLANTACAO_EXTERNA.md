# Implantação externa do Tavernáculo

[Voltar ao README](../README.md) · [Guia técnico](GUIA_TECNICO.md) · [Manual de operação](MANUAL_OPERACAO.md)

Este manual descreve uma implantação paralela no **Cloudflare Workers + D1**, mantendo o Supabase para o login por e-mail. O repositório publicado no GitHub fornece o código. Os dados da loja atual precisam de uma exportação própria.

## 1. Onde a configuração é feita

| Configuração | Onde fica hoje | Onde fica em uma hospedagem externa |
| --- | --- | --- |
| `DB` | Vínculo D1 em [`.openai/hosting.json`](../.openai/hosting.json), provisionado pelo Sites | `d1_databases` no `wrangler.jsonc`. É um vínculo com o banco, sem senha ou URL textual. |
| `SUPABASE_URL` | Variável de ambiente do Worker no Sites | `vars` no Wrangler ou variável no painel do Worker. Exemplo: `https://<ref>.supabase.co`. |
| `SUPABASE_PUBLISHABLE_KEY` | Variável de ambiente do Worker no Sites | Chave publicável do projeto Supabase em `vars` ou no painel. Consulte o projeto escolhido. |
| `TAVERN_ADMIN_KEY` | Segredo de ambiente do Worker | Segredo criado com `wrangler secret put`. Serve para ativar a primeira conta administrativa em um banco novo. |
| SMTP e modelos de e-mail | Authentication no Supabase | Permanecem no Supabase. Host, porta, usuário e senha SMTP não são variáveis do Worker. |
| Frete, WhatsApp e fundos por marca | **Administração → Configurações**, no banco D1 | Mesmos ajustes no painel da nova instalação ou por migração dos dados. |

O Worker lê as variáveis em `env`, no arquivo [`worker/index.js`](../worker/index.js). Alterações no catálogo base e nas imagens passam pelo código. Preços, estoque, permissões e pedidos feitos no site são dados operacionais no D1.

## 2. Preparar o projeto e o banco

Use Git e Node.js 22 ou superior. Planeje a implantação em uma branch ou cópia de trabalho separada. Crie um banco exclusivo para o teste.

```bash
git clone https://github.com/ChristopherNicolasSMM/site-tavernaculo-emporio.git
cd site-tavernaculo-emporio
npm install --save-dev --save-exact wrangler
npx wrangler login
npx wrangler d1 create tavernaculo-external
```

Preencha `wrangler.jsonc` com o ID retornado pelo último comando. Os valores de exemplo abaixo são marcadores.

```jsonc
{
  "name": "tavernaculo-external",
  "main": "external-worker.mjs",
  "compatibility_date": "2026-12-10",
  "workers_dev": true,
  "build": {
    "command": "node scripts/build.mjs"
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "tavernaculo-external",
      "database_id": "SUBSTITUA_PELO_ID_DO_D1",
      "migrations_dir": "drizzle"
    }
  ],
  "vars": {
    "SUPABASE_URL": "https://SEU-PROJETO.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_SUBSTITUA"
  }
}
```

Use a chave **publishable**. As chaves `service_role` e `sb_secret_…` são privilegiadas e o Tavernáculo não precisa delas para o login. Para testes locais, guarde o segredo administrativo em `.dev.vars` e adicione ao `.gitignore` os padrões `.dev.vars*` e `.env*`. Para produção, insira o segredo no prompt do Wrangler.

## 3. Adaptar a autenticação ao host externo

No Sites, os cabeçalhos de identidade ChatGPT vêm da plataforma. Em um Worker servido diretamente ao público, qualquer cliente pode enviar esses nomes de cabeçalho. Portanto, a entrada externa precisa descartá-los antes de encaminhar a requisição. Use o Supabase como login da instalação externa.

Crie `external-worker.mjs` na raiz da cópia externa:

```js
import app from './dist/server/index.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (['/signin-with-chatgpt', '/signout-with-chatgpt'].includes(url.pathname)) {
      return Response.redirect(new URL('/minha-conta', url), 303);
    }

    const headers = new Headers(request.headers);
    for (const name of [...headers.keys()]) {
      if (name.startsWith('oai-authenticated-')) headers.delete(name);
    }

    return app.fetch(new Request(request, { headers }), env);
  }
};
```

Na cópia externa, ajuste [`web/app.js`](../web/app.js): remova o botão e os textos do login ChatGPT na tela de entrada, mantenha a entrada por e-mail e faça a interface de saída retornar a `/minha-conta` depois do pedido de logout. O redirecionamento do wrapper também cobre links antigos. Mantenha o módulo direto do Worker reservado ao ambiente Sites. A entrada externa acima é um exemplo para essa nova instalação, não um arquivo já habilitado no projeto publicado.

No **Supabase → Authentication**:

1. Habilite o provedor **Email** e a confirmação de e-mail.
2. Adicione `https://<domínio-teste>/minha-conta` como URL de retorno autorizada. Se reutilizar o Supabase atual, preserve a configuração da origem que continua em produção durante o teste.
3. Confirme que o e-mail de cadastro contém um link e que o modelo **Reset Password** contém `{{ .Token }}`. A tela de recuperação da loja recebe esse código numérico. Para vincular identidades no site de origem, o modelo **Magic Link** deve incluir `{{ .ConfirmationURL }}`. Abra o link de vínculo no navegador onde o ChatGPT está conectado.
4. Use o SMTP já configurado nesse projeto ou configure outro no projeto de teste. Verifique a chegada e o conteúdo dos dois e-mails.
5. Na mudança de domínio, autorize também `https://<novo-domínio>/minha-conta` e ajuste a **Site URL** para a origem escolhida.

## 4. Aplicar migrações e testar

```bash
npx wrangler d1 migrations apply DB --local
node scripts/build.mjs
node scripts/validate-artifact.mjs
npx wrangler dev --local-protocol https
```

Use HTTPS e a origem exibida pelo Wrangler. Os cookies de idade e sessão usam `Secure`. Para testar o envio do Supabase localmente, autorize o endereço completo de `/minha-conta` correspondente à origem de teste. Uma base D1 nova começa com a estrutura e o catálogo empacotado. Pedidos e ajustes do painel da loja publicada não são copiados por essas migrações.

Para publicar a instalação de teste:

```bash
npx wrangler d1 migrations apply DB --remote
npx wrangler secret put TAVERN_ADMIN_KEY
npx wrangler deploy
```

Confirme o vínculo de banco antes de rodar comandos com `--remote`. Em um banco novo, confirme o e-mail da conta que será administradora, entre em **Minha conta** e use **Ativar primeira conta administrativa** com a chave salva no Worker. Se a base já tem administradores migrados, valide as contas vinculadas em vez de tentar um novo bootstrap.

## 5. Levar os dados da loja atual

| O que precisa levar | Caminho |
| --- | --- |
| Só os produtos atuais | Exporte o catálogo em **Administração → Backup e catálogo**. No painel de destino, analise o arquivo e confirme a importação. |
| Pedidos, contas, configurações, cupons e lixeira | Baixe o backup completo. Aplique as migrações em um D1 novo e importe os registros por um processo de restauração, preservando os IDs e as chaves estrangeiras. |
| Acessos por e-mail | Reutilize o mesmo projeto Supabase quando possível e migre os vínculos `email_identities` junto com `accounts`. O backup da loja contém vínculos e perfis, enquanto as credenciais de autenticação permanecem no Supabase. |

O backup atual é JSON, com tabelas no campo `tables`. Ele precisa ser convertido em instruções de inserção ou carregado por um importador no destino. Use `accounts` antes das tabelas que referenciam contas, como `orders`, `email_identities` e `account_restrictions`. Preserve o campo de dados JSON de cada registro de produto ou pedido. Use `baseCatalog` como referência da versão empacotada, sem duplicá-lo nas linhas de produtos. Valide contagens e amostras antes de importar a base final.

Contas que só usam ChatGPT precisam confirmar e vincular um acesso por e-mail no site atual **antes** da mudança, especialmente administradores e operadores. Se for necessário trocar de projeto Supabase, trate a associação entre identidades separadamente e confirme a titularidade. E-mail coincidente, sozinho, não autoriza transferir pedidos ou permissões.

### Exemplo de restauração para um banco vazio

Para um backup recente no formato atual, salve o exemplo abaixo como `gerar-restauracao.py` em um diretório privado. Ele gera `INSERTs` com os campos conhecidos e preserva IDs e referências. Um backup antigo com tabelas ou colunas faltantes exige ajuste antes da execução.

```python
import json
import sys
from pathlib import Path

backup = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
if backup.get("format") != "tavernaculo-backup" or backup.get("version") != 1:
    raise SystemExit("Formato de backup incompatível.")

# A ordem preserva as dependências entre contas, pedidos e vínculos.
columns = {
    "accounts": ("id", "email", "role", "profile"),
    "products": ("id", "data"),
    "settings": ("id", "data"),
    "coupons": ("code", "kind", "amount", "active"),
    "orders": ("id", "created_at", "status", "data", "account_id"),
    "email_identities": ("provider_id", "account_id"),
    "account_restrictions": (
        "account_id", "kind", "expires_at", "reason", "updated_at", "updated_by"
    )
}

def sql_value(value):
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(int(value))
    if isinstance(value, str):
        return "CAST(X'" + value.encode("utf-8").hex() + "' AS TEXT)"
    raise ValueError(f"Tipo inesperado: {type(value).__name__}")

tables = backup["tables"]
for table, names in columns.items():
    for row in tables[table]:
        values = ", ".join(sql_value(row[name]) for name in names)
        print(f"INSERT INTO {table} ({', '.join(names)}) VALUES ({values});")
```

Gere o SQL e teste em uma base local recém-migrada. Use bases novas para evitar conflito de chaves e manter a origem intacta.

```bash
python3 gerar-restauracao.py backup.json > restauracao.sql
npx wrangler d1 execute DB --local --file=restauracao.sql
npx wrangler d1 execute DB --local --command="PRAGMA foreign_key_check;"
```

Compare as contagens das tabelas e as amostras de pedidos e contas no painel. Depois de validar, carregue o mesmo arquivo em um D1 remoto **novo e já migrado** com `npx wrangler d1 execute DB --remote --file=restauracao.sql`. O arquivo gerado contém os mesmos dados pessoais do backup. Mantenha `backup.json` e `restauracao.sql` fora do Git.

## 6. Conferência antes de ligar o domínio

- Abra a vitrine e um produto por link direto, confirme a idade e recarregue.
- Teste cadastro, confirmação por e-mail, login, recuperação e saída.
- Entre com uma conta já vinculada e confira o histórico e o grupo de acesso que vieram da origem.
- Teste sacola, cupom, retirada, simulação de entrega e os status do pedido em ambiente de teste.
- Valide que o painel passa a exigir a identidade do Supabase e que uma conta comum recebe acesso negado.
- Compare catálogo, pedidos, contas, cupons, configurações e produtos na lixeira com a origem. Faça uma exportação final perto da mudança se a loja continuar recebendo pedidos.
- Só então associe o domínio definitivo ao Worker no Cloudflare e atualize os retornos do Supabase.

Em uma hospedagem estática, cPanel/PHP ou servidor Node convencional, mantenha o Worker em um serviço compatível ou adapte a API e a camada D1 para o runtime e o banco disponíveis. A pasta `web/` contém a interface, e os fluxos de conta, pedidos e administração dependem da API.

## Referências

- [Cloudflare Workers — configuração do Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/)
- [Cloudflare Workers — segredos](https://developers.cloudflare.com/workers/configuration/secrets/)
- [Cloudflare D1 — comandos Wrangler e migrações](https://developers.cloudflare.com/workers/wrangler/commands/d1/)
- [Supabase Auth — URLs de retorno](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase Auth — SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
