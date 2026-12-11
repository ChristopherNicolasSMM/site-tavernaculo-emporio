# Migração do D1 para o Supabase

O esquema privado `tavernaculo` recebe os dados operacionais. A autenticação permanece no esquema gerenciado pelo Supabase. O catálogo base continua versionado em `catalog.json`. O backup do D1 inclui as alterações e os registros de exclusão que substituem itens do catálogo base.

1. Extraia um backup pela aba **Backup e catálogo**, em sessão administrativa do Tavernáculo.
2. Confira as sete contagens com `node scripts/import-d1-backup.mjs --check caminho.json`.
3. Para ensaiar a importação, execute primeiro a migração do esquema e envie o SQL à conexão protegida já configurada no cliente. Use `set -o pipefail` e `node scripts/import-d1-backup.mjs --sql caminho.json | psql -X -v ON_ERROR_STOP=1`. O SQL contém dados de clientes e deve circular apenas na conexão autorizada.
4. O script protege registros existentes contra substituição e compara conteúdo e contagens dentro da transação. Repetir o mesmo backup é seguro. Uma cópia diferente exige preparar um destino limpo, evitando sobrescrever operações posteriores.
5. O corte depende da adaptação das consultas do Worker a Postgres e da verificação com dados de produção. Na janela de corte, pause novas gravações, gere a cópia final e valide pedidos, contas vinculadas, catálogo, cupons e configurações antes de liberar a loja.

Solicitações de vínculo de e-mail em andamento são temporárias e ficam fora do backup atual. Após o corte, quem tiver uma solicitação pendente poderá iniciar o vínculo de novo.

## Worker

O Worker seleciona o Postgres apenas com `TAVERN_DATABASE=postgres`. Configure também `TAVERN_SUPABASE_SERVER_KEY` como segredo de servidor e mantenha a URL de autenticação existente. A função `tavernaculo_database` usa consultas autorizadas geradas a partir do código. O endpoint aceita apenas o papel de servidor e preserva os lotes em uma transação. Se a conexão falhar, o Worker retorna erro e evita gravar no D1 por engano.

Antes de ativar, execute o ensaio com uma cópia real e verifique o catálogo, checkout, mudança de status, edição de produto e vínculo de conta com o Postgres selecionado. Ao modificar consultas do Worker, regenere o SQL com `node scripts/generate-postgres-gateway.mjs` e versione a alteração em nova migração antes de publicar código que dependa dessas consultas.

O backup gerado no Supabase usa o formato 2 e inclui inventário, reservas, movimentações, recebimentos e lançamentos financeiros. O exportador lê todas as tabelas na mesma consulta. Solicitações temporárias de vínculo de e-mail e seus verificadores permanecem fora do arquivo. O importador de migração D1 aceita apenas o formato 1. O painel exporta a cópia completa do Supabase, mas ainda não oferece restauração pelo próprio painel.

### Restaurar backup PostgreSQL (formato 2)

Prepare um destino PostgreSQL separado com as migrações originais de `supabase/migrations` e sem registros do aplicativo. A restauração usa uma conexão administrativa com permissão para alterar os gatilhos de estoque. A partir da raiz do repositório, aponte explicitamente o cliente para o destino:

```bash
set -o pipefail
node scripts/restore-postgres-backup.mjs /caminho/privado/backup.json |
  psql -X -v ON_ERROR_STOP=1 --dbname=service=tavernaculo_homologacao
```

O script instala os registros em uma única transação, mantém as chaves estrangeiras ativas e preserva os saldos e movimentos já registrados no backup. O destino deve estar vazio e ainda sem `tavernaculo_next`. A restauração cobre as tabelas do aplicativo exportadas pelo painel. Para recuperar autenticação, restaure também os usuários do Supabase Auth pelo procedimento administrativo do Supabase e preserve o vínculo dos identificadores.

Depois da restauração, execute o ensaio relacional e confira pedidos, estoque e financeiro. O teste `npm run test:relational` exporta um backup sintético pelo Worker, restaura em um segundo banco descartável, reconcilia as tabelas e confirma uma nova venda.
