# Catálogo e pedidos relacionais

Esta primeira etapa é um ensaio. O Worker, as APIs públicas e o esquema operacional continuam usando as tabelas atuais. Os arquivos deste diretório ficam fora da aplicação automática de migrações.

## Ensaio

A partir da raiz do repositório, execute `node scripts/rehearse-relational-migration.mjs | psql -X -v ON_ERROR_STOP=1` usando uma conexão PostgreSQL administrativa já configurada. Use `set -o pipefail` em Bash para propagar uma falha do gerador. A transação usa uma visão consistente da origem e termina com `ROLLBACK`. O ensaio só devolve contagens.

- A cópia aplica a mesma precedência do Worker entre o catálogo base e as substituições no Supabase. Preserva SKUs, registros ocultos, itens na lixeira e a ordem das fotos, especificações e notas.
- Pedidos legados podem ter subtotal ausente. O total registrado é mantido e o subtotal permanece nulo.
- O item vendido guarda seu próprio nome, quantidade e preço unitário em centavos. A validação compara cada linha com o JSON original e altera o preço do catálogo dentro do ensaio para confirmar a independência.
- Se um item vendido apontar para um SKU inexistente, a chave estrangeira interrompe a cópia. Resolva a referência com base no histórico antes de repetir.

## Etapas antes do corte

1. Implementar o Worker relacional em ambiente de teste, mantendo os contratos JSON existentes. Adaptar o checkout, as transições de pedidos, as regras de estoque, o financeiro, o Excel e o backup. Preparar a proteção contra alterações de valores históricos após a criação do pedido.
2. Ensaiar com cópia recente e comparar totais por pedido, saldos, reservas, movimentos e lançamentos. Testar compra, pagamento e cancelamento, incluindo checkout repetido e última unidade em disputa.
3. Montar a janela de corte. Pausar gravações, capturar a cópia final, reconciliar e ativar o Worker relacional ainda em manutenção. Liberar gravações depois de validar leitura e conferência financeira.
4. Em caso de falha antes de liberar gravações, retornar ao Worker original. Depois de liberar gravações, reconciliar primeiro qualquer pedido e movimento registrados no novo esquema. Manter as tabelas antigas disponíveis durante a estabilização.

O ensaio atual deixa contas e autenticação, estoque e financeiro no esquema original. As tabelas de estoque serão ligadas ao catálogo e aos itens normalizados na etapa de integração, em conjunto com os gatilhos que hoje leem os itens do pedido no JSON.
