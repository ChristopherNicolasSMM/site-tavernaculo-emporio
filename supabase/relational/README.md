# Esquema PostgreSQL relacional

O esquema `tavernaculo_next` mantém produtos e pedidos normalizados. Preços de catálogo e preços unitários vendidos são armazenados separadamente. As projeções do gateway preservam o contrato da API. Contas, configurações, estoque e financeiro usam tabelas de `tavernaculo`, com chaves estrangeiras para os produtos e pedidos relacionais.

Use o [guia de implantação](../../docs/IMPLANTACAO_GIT.md) para instalações novas. O script `scripts/rehearse-relational-migration.mjs --full` permite conferir uma virada em uma cópia do banco. O ensaio verifica equivalência de dados, reserva, baixa, recebimento e independência do preço vendido. A transação do ensaio termina em rollback.

Para evoluir o banco em produção, acrescente migrações e aplique-as na ordem. Para alterar o conjunto de consultas aceitas pelo gateway, gere o SQL com `node scripts/generate-postgres-gateway.mjs --relational-references` e publique-o antes do Worker que depende dele.

O formato atual de backup é 3. Consulte [backup e restauração](../../docs/INFINITEPAY.md#backup-e-restauração). O comando `npm test` valida a instalação, a restauração e a repetição de uma confirmação Pix sem duplicar recebimento ou baixa.
