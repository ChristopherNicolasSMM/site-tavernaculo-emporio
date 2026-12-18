# Tavernáculo 1.6.0

- Pagamento Pix com InfinitePay, atualização automática no retorno e acompanhamento em Minha conta.
- Administração de pagamentos com referência do provedor, pedidos de teste e conferência de recebimentos fora do prazo.
- Backup relacional versão 3 com pagamentos, notificações e histórico administrativo. A restauração aceita o formato anterior.
- Modelos de Pedido recebido e Pagamento confirmado com fila de reenvio. A entrega depende de configuração do Resend e do agendador.
- Prévia de e-mails e envio de teste para a própria conta administrativa quando o provedor está configurado.
- Área do desenvolvedor para páginas HTML em rascunho, prévia e publicação.
- Menu administrativo agrupado, com navegação lateral no computador e grupos recolhíveis no celular.

## Operação

Consulte o [manual administrativo](ADMIN.md), o [guia de pagamentos e restauração](INFINITEPAY.md), a [configuração de e-mails](ORDER-EMAIL.md) e o [guia de páginas HTML](DEVELOPER.md).

Para atualizar uma instalação com o checkout relacional já ativo, aplique as migrações 15, 16, 17 e 18 em ordem e publique o Worker gerado com `node scripts/build.mjs`. O backup relacional inclui as configurações e os registros de pagamento. A fila de e-mails e as identidades do Supabase Auth exigem recuperação separada.

## Validação

O ensaio com Pix simulado verifica a restauração e o reprocessamento sem duplicar o recebimento ou a baixa de estoque. A fila é testada com falha simulada e retentativa. O teste de entrega real depende das credenciais do ambiente.
