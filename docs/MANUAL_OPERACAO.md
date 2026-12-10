# Manual de operação

[Voltar ao README](../README.md) · [Abrir Administração](https://tavernaculo.silver-bread-1457.chatgpt.site/admin)

## Catálogo e produtos

Abra **Administração → Produtos**. Pesquise por nome, marca ou estilo e use os filtros de marca, categoria e situação. **Adicionar produto** e **Editar** abrem uma janela no painel.

| Campo ou ação | Efeito na loja |
| --- | --- |
| Exibir no catálogo | Define se o produto aparece na vitrine. |
| Em estoque | Permite a compra quando há preço cadastrado. Ao desmarcar, a vitrine exibe **Fora de estoque**. |
| Exibir selo Sazonal | Identifica itens sazonais na vitrine e na ficha. |
| Preço normal e promocional | O painel recebe valores em reais. Deixe o preço normal vazio para exibir **Preço a confirmar**. A promoção deve ser menor que o preço normal. |
| Ficha técnica e notas sensoriais | Use uma informação por linha. Na ficha, separe nome e valor com dois-pontos. |
| Imagens | Use um endereço HTTPS por linha. Os caminhos locais já cadastrados podem ser mantidos. A primeira imagem é a capa. |
| Imagem ilustrativa ou arte do rótulo | Identifica na galeria o tipo de imagem apresentado ao cliente. |
| Excluir produto | Move para a lixeira os itens sem pedidos vinculados. Use o filtro **Lixeira** para restaurá-los. |

Se um produto já foi incluído em qualquer pedido, inclusive cancelado, desmarque **Exibir no catálogo** para retirá-lo da vitrine.

## Pedidos, entrega e pagamento

1. O cliente escolhe os produtos, informa os dados e registra o pedido. A retirada tem frete zero. Na entrega local, a loja aplica a taxa se o CEP corresponde ao prefixo configurado.
2. O pedido inicia em **Aguardando pagamento**. O cliente combina o pagamento fora do site pelo canal informado.
3. A Administração confirma o pagamento. O pedido pode seguir para **Em preparo** e **Concluído**.
4. Usuários da Logística consultam pedidos e dão andamento aos pedidos já pagos conforme o status disponível.

Em **Configurações**, ajuste o prefixo de CEP, a taxa de entrega e o WhatsApp usado para combinar pagamento. Na listagem, busque por código, cliente ou telefone. Os clientes acompanham em **Minha conta** os pedidos que fizeram com a sessão aberta.

## Cupons

Em **Administração → Cupons**, crie um código de valor fixo ou percentual e ative-o. A sacola aceita um cupom por pedido. O servidor valida o código e calcula o desconto sobre o subtotal dos produtos. O frete é calculado separadamente.

## Usuários e permissões

| Grupo | Acesso |
| --- | --- |
| Cliente | Perfil próprio e histórico dos próprios pedidos. |
| Logística | Operação de pedidos pagos e acesso às configurações conforme as permissões atribuídas. |
| Administrador | Catálogo, pedidos, usuários, cupons, permissões e backups. |

Em **Usuários**, busque por nome, e-mail ou telefone. O operador aparece após o primeiro acesso a **Minha conta**. Selecione o grupo e salve. Em **Permissões**, escolha se a Logística pode visualizar, editar ou ficar sem acesso a cada configuração.

Use **Restringir acesso** para bloquear, banir ou liberar uma conta. A restrição pode ter prazo ou ser permanente. O prazo vence automaticamente. O motivo interno fica no painel. As regras são aplicadas quando a loja identifica a conta no login ou na operação autenticada.

## Backup, exportação e importação

- **Baixar backup do banco** gera um JSON de dados operacionais, incluindo pedidos, contas e contatos. Guarde-o em local privado.
- **Exportar catálogo JSON** gera o arquivo voltado à manutenção dos produtos. Os valores monetários no JSON são expressos em centavos.
- **Analisar arquivo** valida a importação e mostra inclusões, atualizações e registros sem alterações. Revise a lista antes de confirmar.
- A importação identifica o produto pelo ID e pode associá-lo por marca e nome quando o ID não corresponde. Produtos ausentes do arquivo são preservados. Para importar um produto que está na lixeira, restaure-o antes.

O arquivo de backup completo serve de base para uma migração orientada. A importação pelo painel é destinada ao catálogo.
