# Implantação e migração a partir do GitHub

Este roteiro cobre o Tavernáculo 1.6.0 no **ChatGPT Sites + Supabase PostgreSQL**. O clone traz o código, o catálogo base, as migrações e os modelos. Os pedidos, as contas, os saldos, os segredos e as configurações de cada provedor são recuperados ou cadastrados separadamente.

## 1. Clonar e validar

Use Git, Node.js 22 ou superior, npm e o cliente PostgreSQL `psql`. Tenha um Site e um projeto Supabase separados para homologação.

```bash
git clone --branch v1.6.0 https://github.com/ChristopherNicolasSMM/site-tavernaculo-emporio.git
cd site-tavernaculo-emporio
npm ci
node scripts/build.mjs
npm run validate
TAVERN_RELATIONAL_SOURCE=. node --test test/*.test.mjs
```

O artefato do Worker fica em `dist/server/index.js`. O descritor `.openai/hosting.json` associa a implantação ao projeto Sites. Em um Site novo, use o descritor e o repositório de origem vinculados a ele antes de empacotar. O repositório GitHub e o repositório de origem vinculado ao Site podem ser distintos. Publique o artefato correspondente ao commit enviado ao Site. Para hospedagem fora do Sites, veja a [adaptação do ambiente externo](IMPLANTACAO_EXTERNA.md), especialmente os cabeçalhos de identidade.

## 2. Escolher o caminho do banco

| Origem | Procedimento |
| --- | --- |
| Supabase novo | Instale a base em `supabase/migrations/`, prepare o esquema relacional e aplique as extensões 11 a 18. |
| Loja no D1 | Exporte o backup formato 1. Instale a base no Supabase, [importe o backup D1](../supabase/MIGRACAO-D1.md) e só então faça a virada relacional. |
| Supabase legado | Exporte o backup. Ensaie a virada relacional em uma cópia recente com contas, pedidos, estoque e financeiro. |
| Supabase já relacional | Confira as migrações e objetos já instalados. Aplique só as extensões faltantes em ordem. Na atualização da produção 1.5 para 1.6, foram aplicadas as extensões 15 a 18. |
| Backup formato 3 | Prepare um destino separado com o esquema relacional e as extensões de pagamento. [Restaure o backup](INFINITEPAY.md#backup-e-restauração) antes de liberar gravações. |

Configure um serviço de conexão do PostgreSQL, por exemplo `tavernaculo_homologacao`, com acesso administrativo. Confirme o projeto de destino no painel antes de executar SQL. Em Supabase **novo**, aplique as migrações de base uma vez, em ordem, pelo mecanismo de migrações do projeto. Se estiver usando `psql` diretamente, registre quais arquivos aplicou para evitar reaplicação pelo CLI.

### Preparar a virada relacional

Na cópia de homologação com a base instalada, gere e execute o ensaio completo. Ele termina em `ROLLBACK`:

```bash
set -o pipefail
node scripts/rehearse-relational-migration.mjs --full |
  psql -X -v ON_ERROR_STOP=1 --dbname=service=tavernaculo_homologacao
```

Confira os resultados antes de preparar o SQL definitivo. O gerador foi escrito para ensaio. Para aplicar em um destino sem a estrutura relacional, gere um arquivo, revise a transação e substitua **somente o `ROLLBACK;` final** por `COMMIT;`. Preserve o `ROLLBACK TO SAVEPOINT` interno. Execute primeiro em homologação com `psql -X -v ON_ERROR_STOP=1 --dbname=service=tavernaculo_homologacao -f arquivo-revisado.sql`. Aplique então as extensões 11 a 18 na ordem numérica, de acordo com o histórico do destino. O [guia relacional](../supabase/relational/README.md) explica as verificações de cópia e os vínculos.

Compare as quantidades de pedidos e itens, os valores vendidos, as reservas, o estoque e o financeiro. Para uma instalação nova com restauração, siga o [procedimento de restauração](INFINITEPAY.md#backup-e-restauração) antes de abrir o checkout. Preserve os identificadores do Supabase Auth ao recuperar contas. A fila de entrega de e-mails e as identidades do Auth têm recuperação separada do backup operacional.

## 3. Configurar o Site

| Variáveis | Configuração |
| --- | --- |
| `TAVERN_DATABASE`, `TAVERN_RELATIONAL_READS` | Use `postgres` e `1` depois que o gateway relacional estiver instalado. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | URL e chave pública do projeto escolhido. |
| `TAVERN_SUPABASE_SERVER_KEY`, `TAVERN_ADMIN_KEY` | Chave privilegiada do Supabase e segredo para ativar o primeiro administrador. Cadastre como segredos do Site. |
| `TAVERN_STORE_ORIGIN` | URL HTTPS pública do ambiente, sem caminho. |
| `TAVERN_INFINITEPAY_ENABLED`, `TAVERN_INFINITEPAY_HANDLE`, `TAVERN_INFINITEPAY_API_KEY`, `TAVERN_INFINITEPAY_WEBHOOK_URL` | Configure a InfiniteTag sem cifrão, a chave como segredo e o webhook conforme o [guia de pagamentos](INFINITEPAY.md). Ative o Pix depois de validar a configuração. |
| `TAVERN_RESEND_API_KEY`, `TAVERN_ORDER_EMAIL_FROM`, `TAVERN_ORDER_EMAIL_RUN_KEY` | Cadastre a chave do provedor, o remetente verificado e o segredo do agendador. Configure a chamada periódica depois da publicação, conforme o [roteiro de e-mails em produção](ORDER-EMAIL.md#implantação-em-produção), com DNS na Hostinger, segredos do Site e agendamento com Supabase Vault. |

No Supabase Auth, ajuste a URL do site, os redirecionamentos autorizados, o SMTP e os [modelos de autenticação](../supabase/templates/). Nas variáveis do Site, use segredos para chaves privilegiadas. As alterações de variáveis no Sites entram em vigor na publicação seguinte.

## 4. Publicar, conferir e reverter

1. **Homologação.** Publique o artefato validado. Confira login, catálogo, sacola, checkout, webhooks, histórico e painel Pagamentos. Simule confirmação repetida e verifique um único recebimento e uma única baixa de estoque.
2. **Corte de uma loja existente.** Programe uma janela de manutenção e pare as gravações durante a exportação final e a reconciliação. `TAVERN_MAINTENANCE=1` bloqueia gravações da API comum após republicar. Durante uma migração de dados, coordene também a pausa do agendador de e-mail e a retenção ou reconciliação de callbacks de pagamento, pois o webhook tem rota própria.
3. **Produção.** Confirme o destino, aplique apenas as migrações pendentes e publique o commit validado. Confira a versão publicada, leia o catálogo, faça login administrativo e verifique se o backup inclui pagamentos. Quando as conferências passarem, libere gravações e faça um teste controlado. Para provar entrega, confirme o recebimento das duas mensagens em uma caixa de teste.
4. **Reversão.** Registre o commit e a versão anterior do Site. Se houver falha, pause gravações, preserve os registros novos e reconcilie pedidos, pagamentos e movimentações antes de trocar o gateway ou restaurar dados. Para uma falha restrita ao Worker, republique uma versão anterior compatível com o banco. Use a restauração apenas em destino separado até verificar o conteúdo.

Mais detalhes em [Validação em produção](VALIDACAO_PRODUCAO.md), [Manual administrativo](ADMIN.md) e [Notas da v1.6.0](RELEASE-1.6.0.md).
