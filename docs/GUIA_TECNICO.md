# Guia técnico

[Voltar ao README](../README.md) · [Manual de operação](MANUAL_OPERACAO.md) · [Implantação pelo Git](IMPLANTACAO_GIT.md)

## Arquitetura

| Camada | Responsabilidade |
| --- | --- |
| Interface | HTML, CSS e JavaScript para vitrine, contas e painel. |
| Worker | Serve a interface, valida idade e acesso, aplica as regras comerciais e responde às rotas da API. |
| Supabase PostgreSQL | Persiste catálogo e pedidos relacionais, contas, estoque, financeiro, pagamentos e fila de e-mails. |
| Supabase Auth | Autentica por e-mail e senha e usa SMTP para confirmação e recuperação. |
| ChatGPT Sites | Publica o Worker e fornece a identidade verificada do login do ChatGPT. |

## Build e verificação

```bash
node scripts/build.mjs
node scripts/validate-artifact.mjs
```

O primeiro comando incorpora os arquivos WebP, a interface e o catálogo inicial no módulo Worker gerado. Use esse comando quando preparar uma publicação. Os arquivos em `dist/` são derivados do código e ficam fora do controle de versão.

## Configuração de ambiente

| Nome | Uso |
| --- | --- |
| `TAVERN_SUPABASE_SERVER_KEY` | Segredo usado pelo Worker para acessar o gateway relacional. |
| `SUPABASE_URL` | URL base do projeto de autenticação. |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável do projeto Supabase usada pelo Worker. |
| `TAVERN_ADMIN_KEY` | Segredo de ativação da primeira conta administrativa em **Minha conta**. |

Cadastre os valores no ambiente de execução. Mantenha senhas SMTP, chaves privadas e backups reais fora do repositório.

### Autenticação

O projeto de autenticação da loja é **Tavernaculo-Emporio**. Para configurar outro ambiente:

1. Habilite o provedor **Email** e a confirmação de cadastro no Supabase.
2. Em **URL Configuration**, defina a origem do site e autorize o retorno para `/minha-conta` no domínio usado pelo ambiente.
3. Mantenha o link de confirmação de cadastro no modelo correspondente. Em **Reset Password**, inclua `{{ .Token }}`, pois a loja solicita o código.
4. Configure o SMTP no Supabase e teste os dois e-mails antes de liberar o acesso por senha aos clientes.
5. Configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no Worker. Com ambas as variáveis presentes, a interface exibe o acesso por e-mail.

Quem já usa ChatGPT pode vincular um acesso de e-mail confirmado em **Minha conta**. O vínculo usa o modelo **Magic Link** com `{{ .ConfirmationURL }}` no Supabase. Abra o link no mesmo navegador e com a mesma conta ChatGPT conectada. O pedido de vínculo é de uso único e expira em 15 minutos. A ligação preserva o ID interno do cadastro e, por consequência, o histórico de pedidos e o grupo de acesso. A verificação de idade usa cookie por 30 dias. A sessão de login por e-mail usa um cookie de autenticação separado.

## Dados e migrações

O arquivo [`catalog.json`](../catalog.json) contém o catálogo distribuído com o código. O instalador carrega esse catálogo no esquema relacional. As alterações feitas no painel passam a valer no banco.

O [instalador PostgreSQL](../scripts/install-postgres.mjs) provisiona projetos vazios. Para mudanças de esquema ou dados, acrescente uma migração versionada e mantenha as migrações aplicadas como histórico. Valide a atualização usando uma base separada com exemplos de produtos editados, pedidos e contas existentes.

## Publicação e portabilidade

Para publicar no **Sites**, use o Worker gerado, o manifesto em `.openai/hosting.json` e as migrações na versão do projeto. Depois da publicação, confira a vitrine, um produto, o Mapa de Sabores e o painel com uma conta autorizada. Quando houver mudança em autenticação, teste também confirmação, recuperação e vínculo de identidade.
