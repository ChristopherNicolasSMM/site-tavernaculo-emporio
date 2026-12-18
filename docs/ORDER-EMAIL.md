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

Em **Administração → E-mails**, escolha um evento e edite o assunto e a mensagem para experimentar um rascunho. A prévia apresenta um pedido fictício. O botão de teste envia para o endereço da conta administrativa autenticada e fica disponível após a configuração do Resend. Salve o rascunho antes de mudar de evento. Os envios automáticos usam o último modelo publicado ou o modelo padrão do repositório.

## Implantação em produção

### Verificar o domínio do remetente

1. Em **Resend → Domains**, adicione o domínio do endereço remetente. No Tavernáculo, o domínio usado é `brasaeagulha.com.br`. Clientes podem receber mensagens em endereços de outros domínios.
2. Abra **Hostinger → Domínios → DNS / Nameservers → Registros DNS** caso a Hostinger hospede a zona DNS. Caso os nameservers apontem para outro provedor, edite a zona nele.
3. Cadastre os registros exibidos pelo Resend. Na implantação do Tavernáculo, os registros eram os seguintes. Em outra implantação, copie os valores do painel do seu domínio.

| Tipo | Nome no hPanel | Conteúdo ou destino | TTL |
| --- | --- | --- | --- |
| TXT | `resend._domainkey` | Valor DKIM completo do Resend, incluindo o prefixo `p=` | Padrão do hPanel |
| CNAME | `rsend` | `rsend-sae1.forge.rmta.net` | 3600 |
| CNAME | `send` | `send.forge.rmta.net` | 3600 |

Na Hostinger, use os nomes curtos da tabela. Preserve os registros MX do domínio principal para manter o recebimento atual. Para esta integração, deixe **Enable Sending** ligado e **Enable Receiving** desligado no Resend. Aguarde todos os registros exigidos ficarem **Verified**.

### Configurar variáveis no Site

| Variável | Valor | Como guardar |
| --- | --- | --- |
| `TAVERN_RESEND_API_KEY` | Crie em **Resend → API Keys** com permissão **Sending access** para o domínio verificado. | Segredo do Site |
| `TAVERN_ORDER_EMAIL_FROM` | Nome e endereço remetente, por exemplo `Tavernáculo <naoresponda@brasaeagulha.com.br>`. | Variável comum |
| `TAVERN_ORDER_EMAIL_RUN_KEY` | Gere um valor aleatório com `openssl rand -hex 32`. O mesmo valor autentica a chamada do agendador. | Segredo do Site e Supabase Vault |
| `TAVERN_STORE_ORIGIN` | URL pública HTTPS do ambiente. Define o destino do link Minha conta nos e-mails. | Variável comum |

Gere o segredo do agendador uma vez, em um terminal local. O processamento roda no Supabase e no Site. Cadastre os segredos diretamente nos painéis, fora do Git, de arquivos de configuração versionados, do histórico de comandos e das mensagens. Use chaves distintas para homologação e produção. Depois de salvar as variáveis, **republique a versão do Site** para aplicá-las ao Worker.

### Agendar a fila no Supabase

1. Aplique `supabase/relational/18-order-email.sql` se a fila ainda não existir. Habilite `pg_cron`, `pg_net` e Vault no projeto do ambiente.
2. No Vault, crie o segredo `tavernaculo_order_email_run_key` com o mesmo valor usado em `TAVERN_ORDER_EMAIL_RUN_KEY`. Na rotação, atualize o Site e o Vault juntos e republique o Worker.
3. Cadastre o job abaixo pelo SQL Editor com acesso administrativo. Troque o domínio pela origem do ambiente se estiver configurando outra instalação. O SQL busca o segredo no Vault na hora da chamada e guarda no agendamento apenas o nome do segredo.

```sql
select cron.schedule(
  'tavernaculo-order-email',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://tavernaculo.silver-bread-1457.chatgpt.site/internal/order-email',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || decrypted_secret
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    )
    from vault.decrypted_secrets
    where name = 'tavernaculo_order_email_run_key';
  $job$
);
```

### Validar e diagnosticar a entrega

- Use **Administração → E-mails** para conferir os modelos e enviar um teste para a conta administrativa. Para validar a fila e o agendador, use um pedido de teste autorizado e confira as duas mensagens na caixa de destino.
- Confira a execução em **Supabase → Cron** e o resultado de cada mensagem em `tavernaculo_next.order_email_queue`. `provider_id` preenchido indica aceitação pelo Resend. A entrega é confirmada no painel do Resend ou na caixa de destino.
- Se a fila registrar `provider_http_403`, verifique se o domínio do remetente está **Verified** e se a chave de API está ativa e tem acesso a esse domínio. Após a correção, confira a retentativa agendada em `next_attempt_at`. Evite recriar a cobrança ou o pedido para retestar o envio.
- Na implantação de 18/12/2026, o Resend recusou inicialmente os dois testes porque a verificação DNS ainda estava pendente. Depois da verificação, a fila reprocessou os dois avisos do pedido de teste de R$ 1,00 e a chegada das mensagens foi confirmada.

## Editar e publicar o HTML completo

Em **Administração → E-mails**, escolha um evento, edite **HTML completo**, atualize a prévia com dados fictícios e salve o rascunho. Use `{{order_id}}`, `{{total}}`, `{{account_url}}` e `{{subject}}` para incluir dados do pedido. O campo de mensagem em texto simples é usado na versão alternativa do e-mail.

Aplique a migração `19-order-email-template.sql` antes de liberar a publicação dos modelos. **Publicar modelo** ativa o rascunho salvo para os próximos eventos. A fila captura o modelo publicado quando a mensagem entra na fila e mantém a cópia nas retentativas. Os modelos sem personalização usam o HTML padrão do repositório.

## Modelos e histórico de envios

Na aba **Modelos**, salve o HTML e a versão alternativa em texto. Use **Criar versão** para guardar uma cópia, **Comparar HTML** para ver o rascunho atual ao lado da cópia e **Restaurar rascunho** para recuperar um modelo. São mantidas dez versões por evento. Clique em **Publicar modelo** depois de conferir a restauração.

A aba **Histórico de envios** permite cruzar evento, situação, código do pedido e período em páginas de 25 resultados. **Detalhes** mostra o número de tentativas, o último erro, a próxima tentativa e a referência do Resend. A aceitação pelo provedor é registrada quando o Resend retorna o identificador do envio. A confirmação de chegada permanece no provedor ou na caixa de destino.
