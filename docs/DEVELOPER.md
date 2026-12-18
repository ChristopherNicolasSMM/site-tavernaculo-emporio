# Área do desenvolvedor

Em **Administração → Desenvolvedor**, abra uma página pelo endereço desejado. Por exemplo, `politica-de-entrega` corresponde a `/paginas/politica-de-entrega`. Edite o HTML, confira em **Atualizar prévia** e clique em **Salvar rascunho**. **Publicar página** torna o último rascunho salvo disponível aos visitantes que já confirmaram a idade. **Retirar do ar** devolve HTTP 404 e preserva o rascunho.

A edição exige o papel Administrador. O editor aceita HTML e CSS embutido. A política de conteúdo bloqueia JavaScript, formulários e recursos remotos na prévia e na página publicada. A publicação fica restrita aos endereços sob `/paginas/`. Código do servidor e rotas da loja são mantidos pelo repositório.

Rascunhos e publicações são guardados nas configurações do site, com registros separados, e acompanham o backup de configurações.

## Arquivos do repositório

Abra **Desenvolvedor → Arquivos do repositório** para escolher os arquivos versionados de interface e documentação incluídos no build, como `web/index.html`, `web/app.js` e `web/style.css`. O editor salva alterações no banco. Use **Baixar arquivo** para transferir um rascunho para o checkout Git, revisar as alterações, executar os testes e publicar uma versão pelo fluxo de implantação.

Tanto a edição de arquivos quanto a de páginas em `/paginas/` oferecem **Criar versão de backup** e **Restaurar no rascunho**. Cada arquivo ou página guarda as dez versões mais recentes. Restaurar um rascunho de página exige publicar novamente para atualizar o conteúdo público. Os rascunhos e versões acompanham os backups de configurações.
