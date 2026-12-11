# Catálogo e pedidos relacionais

Esta primeira etapa é um ensaio. O Worker, as APIs públicas e o esquema operacional continuam usando as tabelas atuais. Os arquivos deste diretório ficam fora da aplicação automática de migrações.

## Ensaio

A partir da raiz do repositório, instale as dependências com `npm ci` e execute `node scripts/rehearse-relational-migration.mjs | psql -X -v ON_ERROR_STOP=1` usando uma conexão PostgreSQL administrativa já configurada. Use `set -o pipefail` em Bash para propagar uma falha do gerador. A transação usa uma visão consistente da origem e termina com `ROLLBACK`. O ensaio só devolve contagens.

- A cópia aplica a mesma precedência do Worker entre o catálogo base e as substituições no Supabase. Preserva SKUs, registros ocultos, itens na lixeira e a ordem das fotos, especificações e notas.
- Pedidos legados podem ter subtotal ausente. O total registrado é mantido e o subtotal permanece nulo.
- O item vendido guarda seu próprio nome, quantidade e preço unitário em centavos. A validação compara cada linha com o JSON original e altera o preço do catálogo dentro do ensaio para confirmar a independência.
- Se um item vendido apontar para um SKU inexistente, a chave estrangeira interrompe a cópia. Resolva a referência com base no histórico antes de repetir.

## Sincronização e leituras

O ensaio instala os gatilhos de sincronização na própria transação de teste. As gravações do Worker continuam nas tabelas originais e atualizam a cópia relacional na mesma transação. As projeções do catálogo e dos pedidos remontam o JSON para a interface existente.

A opção `TAVERN_RELATIONAL_READS=1` seleciona o gateway alternativo no Worker após o esquema e o gateway serem provisionados em homologação. Gere o SQL do gateway com `node scripts/generate-postgres-gateway.mjs --relational-reads`. Mantenha a opção desativada nos ambientes que ainda usam somente o esquema original.

O ensaio verifica a leitura pelo gateway, a edição do catálogo, a reserva, o cancelamento, a confirmação repetida, o recebimento e a proteção do preço vendido para o papel do aplicativo. Esses testes exercitam o banco e o contrato do gateway. O checkout pelo navegador, o Excel e a restauração de backup devem ser validados no ambiente de homologação.

## Teste integrado local

Com Node.js 22 ou superior e as dependências instaladas, execute `npm run test:relational`. O teste compila o Worker, aplica as migrações em um PostgreSQL descartável e executa o gateway com o papel `service_role`. Usa dados sintéticos e simula apenas o transporte HTTP para o Supabase e a ação de download pelo navegador.

O roteiro cobre a Sussuarana com saldo inicial de 10 unidades, checkout repetido, recusa por estoque insuficiente, cancelamento com liberação da reserva, pagamento e baixa, recebimento e custo, arquivo XLSX reimportado sem duplicação e conteúdo do backup. O preço do catálogo muda no Excel e o preço vendido permanece no pedido e no backup.

## Etapas antes do corte

1. Provisionar o esquema e o gateway em ambiente de homologação. Publicar o Worker da branch nesse ambiente com as leituras relacionais ligadas e verificar checkout, estoque, financeiro, Excel e backup.
2. Ensaiar com cópia recente e comparar totais por pedido, saldos, reservas, movimentos e lançamentos. Testar compra, pagamento e cancelamento, incluindo checkout repetido e última unidade em disputa.
3. Montar a janela de corte. Pausar gravações, capturar a cópia final, reconciliar e ativar o Worker relacional ainda em manutenção. Liberar gravações depois de validar leitura e conferência financeira.
4. Durante a coexistência, desligar as leituras relacionais em caso de falha. As gravações continuam nas tabelas originais. A troca definitiva da origem das gravações e dos gatilhos de estoque e financeiro é uma etapa posterior. Depois dessa troca, reconciliar pedidos e movimentos criados no esquema relacional antes de voltar à versão anterior.

O ensaio atual deixa contas e autenticação, estoque e financeiro no esquema original. As tabelas de estoque serão ligadas ao catálogo e aos itens normalizados na etapa de integração, em conjunto com os gatilhos que hoje leem os itens do pedido no JSON.

## Gravação relacional do catálogo

Em homologação, aplique `06-catalog-writes.sql` e substitua o gateway relacional pelo SQL de `node scripts/generate-postgres-gateway.mjs --relational-catalog-writes`. O contrato do Worker permanece igual. Edição, importação, lixeira e restauração passam a gravar primeiro as tabelas relacionais. A projeção do produto é mantida em uma cópia de compatibilidade na mesma transação para o checkout e o backup atuais. O gateway original continua disponível para reversão enquanto os dois formatos coexistem.

O comando `npm run test:relational` valida esse modo, incluindo preço histórico, reimportação sem duplicações, lixeira e proteção de produto vinculado a um pedido.

## Gravação relacional dos pedidos

Após a etapa do catálogo, aplique `07-order-writes.sql` e publique o SQL gerado com `node scripts/generate-postgres-gateway.mjs --relational-order-writes`. A criação do pedido e as transições de status passam a gravar primeiro o esquema relacional. A cópia de compatibilidade, a reserva e o recebimento participam da mesma transação. A origem da quantidade e do preço vendido passa pelo pedido relacional e seus itens, inclusive ao confirmar um pedido criado antes dessa etapa.

As referências de estoque e financeiro ainda apontam para o identificador na tabela de compatibilidade. Durante a coexistência, o gateway original continua disponível e sincroniza os pedidos antes de calcular a reserva. A retirada dessa cópia exige migrar as chaves estrangeiras e o backup.

## Referências de estoque e financeiro

Após a etapa de pedidos, aplique `08-relational-references.sql` e instale o gateway gerado com `node scripts/generate-postgres-gateway.mjs --relational-references`. O estoque passa a referenciar o produto relacional. Reservas, movimentos vinculados a vendas e recebimentos passam a referenciar o pedido relacional. Uma referência sem correspondência interrompe a migração.

O backup continua no formato 2. Produtos e pedidos passam a ser exportados pelas projeções relacionais e podem ser restaurados pelo procedimento de `../MIGRACAO-D1.md`. O teste integrado reconstrói o esquema relacional após restaurar o backup em um banco vazio, compara os registros e confirma uma nova venda.

## Ensaio completo da virada

Execute `node scripts/rehearse-relational-migration.mjs --full | psql -X -v ON_ERROR_STOP=1` para conferir a base de origem dentro de uma única transação. O ensaio compara as linhas de estoque, reservas, movimentos, recebimentos e lançamentos antes e depois da migração. Também verifica os preços históricos e executa criação de pedido, cancelamento e confirmação repetida com dados sintéticos. A transação termina em `ROLLBACK`.
