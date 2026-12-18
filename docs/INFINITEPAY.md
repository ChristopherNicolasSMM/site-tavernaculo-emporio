# Checkout InfinitePay

Aplique a migração relacional 11 após as migrações do checkout. Configure a origem HTTPS em `TAVERN_STORE_ORIGIN`, a InfiniteTag sem cifrão em `TAVERN_INFINITEPAY_HANDLE` e a chave como segredo em `TAVERN_INFINITEPAY_API_KEY`. Ative `TAVERN_INFINITEPAY_ENABLED=1` após publicar o Worker e configurar a conta de teste.

O botão **Pagar online** usa o total do pedido gravado. O webhook consulta a API do provedor antes de confirmar a venda. Pagamentos recebidos para pedidos cancelados ou com reserva vencida ficam registrados como `review` em `tavernaculo_next.infinitepay_payments`.

Antes de habilitar em produção, valide a entrega do webhook com a conta de recebimento, os métodos oferecidos no checkout e o fluxo de conciliação. O backup do painel ainda precisa incorporar a tabela de pagamentos.

O objeto `webhook` dos novos links usa `TAVERN_INFINITEPAY_WEBHOOK_URL` e assina os eventos `paid`, `refunded` e `canceled`. Em homologação, o endereço é o da Edge Function `webhook-infinitepay` no Supabase. A função consulta a InfinitePay antes de confirmar aprovações. Avisos de cancelamento e estorno são registrados em `tavernaculo_next.infinitepay_notices` para conferência no painel do provedor.

## Conferência pelo painel

Na aba **Pagamentos**, filtre **Pendências** para localizar avisos de cancelamento, de estorno e pagamentos que exigem conferência. Compare a referência e o valor com a InfinitePay. Registre o resultado no campo de observação e use **Registrar conferência**. A ação registra a decisão administrativa. O estorno ou o cancelamento no provedor deve ser efetuado pela equipe no painel da InfinitePay, quando aplicável.

Use **Marcar como teste** no pedido conhecido. A marca fica no histórico junto com a conta administrativa que executou a ação.

## Backup e restauração

Com a migração `17-infinitepay-backup.sql` aplicada, **Administração → Backup e catálogo → Baixar backup do banco** exporta o formato 3. Ele inclui cobranças, referências do provedor, avisos e histórico de conferência no mesmo snapshot dos pedidos e recebimentos. Os logs temporários de diagnóstico seguem a retenção própria.

Restaure o formato 3 em um banco separado com as migrações originais, a estrutura relacional e as migrações de pagamentos aplicadas. Use uma instalação sem contas, pedidos ou registros operacionais. O catálogo inicial instalado pelo esquema relacional pode estar presente. Para restaurar o formato 2, prepare um banco vazio com as migrações originais, antes de instalar o esquema relacional.

```bash
set -o pipefail
node scripts/restore-postgres-backup.mjs /caminho/privado/backup.json |
  psql -X -v ON_ERROR_STOP=1 --dbname=service=tavernaculo_restauracao
```

O procedimento preserva os IDs e os registros de estoque e financeiro. As contas do Supabase Auth têm um procedimento de recuperação próprio. Mantenha os arquivos de backup em armazenamento restrito.

Para repetir o teste local com um Pix simulado, instale as dependências e informe em `TAVERN_RELATIONAL_SOURCE` a raiz do checkout da v1.5.0 com o gerador de ensaio e as migrações originais. Execute `node --test test/restore-payments.test.mjs`. O teste usa dois bancos descartáveis.
