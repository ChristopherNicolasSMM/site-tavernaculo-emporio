# E-mails transacionais

Os pedidos novos geram **Pedido recebido**. A transição de aguardando pagamento para pago gera **Pagamento confirmado**. A fila grava um registro por pedido e evento. Pedidos antigos e restaurações de backup não disparam mensagens.

A fila fica no PostgreSQL, com acesso restrito ao serviço. O envio ocorre fora da requisição de checkout. O Resend recebe uma chave de idempotência por pedido e evento. Falhas temporárias têm novas tentativas com intervalo crescente. Após oito tentativas ou 23 horas desde a primeira tentativa, o registro fica disponível para conferência. O identificador do Resend indica aceitação pelo provedor. A chegada à caixa de entrada depende da entrega.

## Ativação em homologação

1. Aplicar `supabase/relational/18-order-email.sql`.
2. No Site, cadastrar `TAVERN_RESEND_API_KEY` como segredo, `TAVERN_ORDER_EMAIL_FROM` com um remetente em domínio verificado no Resend e `TAVERN_ORDER_EMAIL_RUN_KEY` como segredo aleatório exclusivo da homologação. Revisar `TAVERN_STORE_ORIGIN`, que define o destino do link Minha conta.
3. Agendar um POST a cada minuto para `/internal/order-email`, com o cabeçalho `Authorization: Bearer <TAVERN_ORDER_EMAIL_RUN_KEY>`. Guardar o valor do cabeçalho no cofre de segredos do agendador.
4. Criar um pedido novo em uma conta de teste, confirmar o pagamento e conferir as duas mensagens recebidas. A tabela `tavernaculo_next.order_email_queue` registra tentativas, erros e o identificador do provedor.

A retentativa usa o mesmo conteúdo e a mesma chave. Manter estáveis os modelos e o remetente enquanto houver envios em andamento. Para investigar uma falha definitiva, conferir primeiro a atividade do provedor com a referência do pedido.

## Prévia e teste no painel

Em **Administração → E-mails**, escolha um evento e edite o assunto e a mensagem para experimentar um rascunho. A prévia apresenta um pedido fictício. O botão de teste envia para o endereço da conta administrativa autenticada e fica disponível após a configuração do Resend. Os rascunhos da prévia duram enquanto a tela está aberta. Os envios automáticos usam os modelos do repositório.
