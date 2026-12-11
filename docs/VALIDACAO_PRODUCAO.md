# Validação do Tavernáculo em produção

A versão 1.5.0 corresponde à virada relacional publicada na versão 31 do Site. O [ambiente de produção](https://tavernaculo.silver-bread-1457.chatgpt.site/) usa o PostgreSQL do Supabase. Use a [homologação privada](https://tavernaculo-homologacao.silver-bread-1457.chatgpt.site/) para confirmar pagamentos fictícios e simular erros de estoque.

## Antes de testar

- Entre no painel com uma conta administrativa para consultar pedidos, estoque, financeiro e exportar o backup. Guarde o arquivo em local de acesso restrito.
- Para validar reserva em produção, escolha um SKU com preço, saldo físico e custo reais já conferidos no painel. Registre o saldo inicial. Use retirada, sem cupom e sem pagamento para simplificar a conferência.
- Se ainda não houver estoque cadastrado, faça a conferência visual da loja e use a homologação para a reserva. Cadastre os saldos físicos e custos efetivamente apurados antes dos testes de estoque com registros reais.

## Sequência de conferência

| Ação | Resultado esperado |
| --- | --- |
| Abrir o catálogo e buscar um item | Nome, disponibilidade e preço conferem com o painel. |
| Adicionar um item à sacola e selecionar retirada | O total é o preço vigente multiplicado pela quantidade, com frete zero. Esta etapa já permite validar a loja sem gravar um pedido. |
| Registrar um pedido controlado, se necessário | O checkout gera um código, esvazia a sacola e mostra o status **Aguardando pagamento**. O saldo físico permanece igual e as unidades aparecem como reservadas. |
| Cancelar o pedido pendente pelo painel | A reserva é liberada, o saldo disponível volta ao valor inicial e o financeiro segue sem recebimento para o pedido. |
| Confirmar uma venda em homologação | A reserva vira uma única baixa e o financeiro registra um recebimento. Uma tentativa repetida mantém os totais. |
| Alterar o preço pelo Excel em homologação após criar o pedido | A vitrine mostra o novo preço. O pedido preserva o preço vendido. Reimportar a mesma planilha retorna zero inclusões e zero atualizações. |

Anote o ambiente, horário de Brasília, SKU, código do pedido, estados observados e saldos antes e depois. Use dados fictícios em homologação. Em produção, só confirme o pagamento quando ele tiver sido recebido de fato, pois a ação gera baixa de estoque e lançamento financeiro.

## Verificação e reversão

- Execute `npm ci`, `npm run test:relational` e `npm run validate` para repetir o teste integrado e validar o Worker empacotado.
- O backup do painel usa o formato 2. A [restauração documentada](../supabase/MIGRACAO-D1.md) usa um banco vazio. A cópia anterior à virada permanece no esquema privado `tavernaculo_cutover_backup` do banco de produção.
- Para voltar ao gateway anterior durante a coexistência, remova `TAVERN_RELATIONAL_READS` ou defina o valor `0` nas variáveis do Site e republique. Confira catálogo, sacola e pedidos após a publicação. A cópia de compatibilidade acompanha os pedidos e produtos e permite reverter o gateway sem restaurar o backup anterior à virada.
