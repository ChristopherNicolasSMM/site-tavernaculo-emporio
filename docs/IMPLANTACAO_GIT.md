# Implantação e migração a partir do GitHub

Este roteiro cobre a versão atual do Tavernáculo no **ChatGPT Sites + Supabase PostgreSQL**. O clone traz o código, o catálogo base, as migrações e os modelos. Os pedidos, as contas, os saldos, os segredos e as configurações de cada provedor são recuperados ou cadastrados separadamente.

## 1. Clonar e validar

Use Git, Node.js 22 ou superior, npm e o cliente PostgreSQL `psql`. Tenha um Site e um projeto Supabase separados para homologação.

```bash
git clone https://github.com/ChristopherNicolasSMM/site-tavernaculo-emporio.git
cd site-tavernaculo-emporio
npm ci
npm run build
npm run validate
npm test
```

O artefato do Worker fica em `dist/server/index.js`. O descritor `.openai/hosting.json` associa a implantação ao projeto Sites. Em um Site novo, use o descritor e o repositório de origem vinculados a ele antes de empacotar. O repositório GitHub e o repositório de origem vinculado ao Site podem ser distintos. Publique o artefato correspondente ao commit enviado ao Site.

## 2. Provisionar o Supabase PostgreSQL relacional

Crie um projeto Supabase vazio para o ambiente. Configure um serviço de conexão do PostgreSQL, por exemplo `tavernaculo_homologacao`, com acesso administrativo. Confirme o destino antes de rodar:

```bash
set -o pipefail
node scripts/install-postgres.mjs |
  psql -X -v ON_ERROR_STOP=1 --dbname=service=tavernaculo_homologacao
```

O instalador aplica, em uma transação, a base de estoque e financeiro, o esquema relacional, o gateway atual e as extensões de Pix, backup e e-mails. As verificações internas exercitam o checkout e descartam os dados de teste. O catálogo base acompanha o código. Configure o catálogo comercial, os saldos e as permissões pelo painel antes de liberar vendas.

Para mudar de projeto Supabase, prepare o destino com o mesmo instalador e siga a [restauração de backup formato 3](INFINITEPAY.md#backup-e-restauração). Preserve os identificadores do Supabase Auth ao recuperar as contas. Identidades do Auth e fila de e-mails têm recuperação separada do backup operacional. Compare pedidos, valores vendidos, reservas, estoque e financeiro antes do corte.

Para **atualizar uma instalação existente**, confira o histórico e aplique apenas migrações pendentes. O instalador é para banco vazio. Habilite a limpeza de diagnósticos do checkout pelo SQL em `supabase/operations/checkout-log-retention.sql`. O agendador de e-mails e os segredos são configurados por ambiente.

## 3. Configurar o Site

| Variáveis | Configuração |
| --- | --- |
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
