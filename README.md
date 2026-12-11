# Tavernáculo

Catálogo importado das fichas de Brasiliano, Valirian e S2M Bebidas no repositório Site-Grupo-S2M, commit `2aabe554789fb69bc5edc0aac30342c047ed6599`.

- Execute `npm ci` e depois `node scripts/build.mjs` para empacotar o Worker.
- O armazenamento D1 usa a ligação `DB` e as migrações em `drizzle/`.
- Clientes criam o cadastro automaticamente ao entrar com ChatGPT. Cada conta tem dados cadastrais e histórico dos pedidos feitos após entrar.
- A primeira conta administrativa é ativada em Minha conta com a chave definida no segredo `TAVERN_ADMIN_KEY`. Depois da ativação, o painel usa a identidade da conta e o grupo cadastrado.
- O grupo Logística consulta pedidos e opera o preparo e a conclusão dos pedidos pagos. Administradores definem a visualização e edição de Entrega e frete, Contato para pagamento e Fundos por marca para esse grupo.
- Cupons fixos ou percentuais são cadastrados pelo administrador. A sacola aceita um código por pedido. O desconto é validado no servidor sobre o subtotal dos produtos.
- Antes de aceitar pedidos reais, defina fotos e preços confirmados, o WhatsApp comercial e, se aplicável, o prefixo de CEP e a taxa de entrega local. Retirada tem frete zero.

## Acesso por e-mail e senha

O projeto de autenticação é **Tavernaculo-Emporio**. Configure `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` no servidor após testar a entrega dos e-mails. Sem essas variáveis, a loja oferece o login do ChatGPT. O navegador recebe um cookie seguro de sessão após o login por e-mail.

No Supabase, ative o provedor Email e a confirmação de cadastro. Em Authentication → URL Configuration, use `https://tavernaculo.silver-bread-1457.chatgpt.site` como Site URL e autorize `https://tavernaculo.silver-bread-1457.chatgpt.site/minha-conta` para os redirecionamentos. Mantenha o link padrão no e-mail de confirmação de cadastro. No modelo Reset Password, inclua o código `{{ .Token }}` e instrua a pessoa a digitá-lo na loja. Configure e teste o SMTP com a conta de envio antes de liberar cadastro para o público.

Quem tem uma conta ChatGPT na loja pode criar e confirmar o acesso por e-mail, depois vinculá-lo em **Minha conta**. Esse vínculo mantém o identificador dos pedidos, o cadastro e o grupo de acesso. A migração `0002_email_identity.sql` só adiciona a tabela de vínculos. Os pedidos e perfis continuam no D1.
