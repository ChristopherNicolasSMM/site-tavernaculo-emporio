<div align="center">

<img src="assets/logo.webp" alt="Tavernáculo Empório" width="160">

# Tavernáculo Empório

### Onde o rústico é sagrado

**Vitrine multimarcas de bebidas artesanais, petiscos da casa e harmonizações.**

[![Tavernáculo](https://img.shields.io/badge/Tavernáculo-Ver%20loja-9B5C32?style=for-the-badge)](https://tavernaculo.silver-bread-1457.chatgpt.site)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-E9B949?style=for-the-badge&logo=javascript&logoColor=black)](#início-rápido)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)](docs/GUIA_TECNICO.md)
[![Supabase](https://img.shields.io/badge/Supabase-Auth-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](docs/GUIA_TECNICO.md#autenticação)

**[Visão geral](#visão-geral) · [Recursos](#recursos) · [Início rápido](#início-rápido) · [Documentação](#documentação) · [Estrutura](#estrutura-do-projeto)**

</div>

---

## Visão geral

O **Tavernáculo Empório** reúne cervejas da Brasiliano e da Valirian, bebidas da S2M Bebidas e petiscos congelados da própria casa. O cliente pode descobrir uma marca, consultar uma ficha de produto, escolher uma harmonização e registrar um pedido.

A loja é publicada no **ChatGPT Sites**. O Worker gerencia as regras do catálogo e dos pedidos, com dados operacionais no **Cloudflare D1**. O **Supabase Auth** fornece o acesso por e-mail e senha. O login do ChatGPT também está disponível no ambiente publicado.

## Recursos

| Área | O que oferece |
| --- | --- |
| **Vitrine** | Busca, filtros por marca e categoria, opção de mostrar só itens em estoque, informações de preço e selo sazonal. |
| **Marcas e produtos** | Apresentações individuais, fichas técnicas, notas sensoriais, artes de rótulos e galeria com múltiplas imagens. |
| **Mapa de Sabores** | Recomendações por prato, bebida ou perfil sensorial, com foco em cerveja e orientações para cidra, hidromel e cachaça. |
| **Sacola e conta** | Retirada ou entrega local conforme configuração, cupom, cadastro e histórico de pedidos feitos com a conta. |
| **Administração** | Edição de produtos em janela, estoque, cupons, pedidos, usuários, restrições de acesso e permissões de Logística. |
| **Dados da operação** | Backup manual em JSON e importação do catálogo com análise e confirmação. |

### Links da loja

[Catálogo](https://tavernaculo.silver-bread-1457.chatgpt.site/#catalogo) · [Marcas](https://tavernaculo.silver-bread-1457.chatgpt.site/marcas) · [Mapa de Sabores](https://tavernaculo.silver-bread-1457.chatgpt.site/mapa) · [Minha conta](https://tavernaculo.silver-bread-1457.chatgpt.site/minha-conta) · [Administração](https://tavernaculo.silver-bread-1457.chatgpt.site/admin)

## Início rápido

Use **Git** e **Node.js 22 ou superior** para os comandos de build e validação. O build do projeto usa módulos nativos do Node.js.

```bash
git clone https://github.com/ChristopherNicolasSMM/site-tavernaculo-emporio.git
cd site-tavernaculo-emporio
node scripts/build.mjs
node scripts/validate-artifact.mjs
```

O build gera `dist/server/index.js` com a interface, o catálogo inicial e as imagens empacotados. Para servir a aplicação, execute o artefato em um ambiente Workers com o vínculo `DB` configurado. O comando de validação verifica o formato do artefato e sua entrada `fetch`. Veja os detalhes no [guia técnico](docs/GUIA_TECNICO.md).

## Documentação

| Guia | Conteúdo |
| --- | --- |
| [Manual de operação](docs/MANUAL_OPERACAO.md) | Como administrar produtos, pedidos, cupons, usuários, permissões e backups. |
| [Guia técnico](docs/GUIA_TECNICO.md) | Arquitetura, build, banco, autenticação, publicação e portabilidade. |
| [Implantação externa](docs/IMPLANTACAO_EXTERNA.md) | Variáveis de ambiente, Workers + D1, Supabase, restauração de dados e mudança de domínio. |

## Estrutura do projeto

| Caminho | Finalidade |
| --- | --- |
| [`web/`](web/) | Interface pública, Minha conta e administração. |
| [`worker/index.js`](worker/index.js) | Rotas HTTP, autenticação, catálogo, checkout e administração. |
| [`catalog.json`](catalog.json) | Catálogo inicial e fichas de produtos que acompanham o código. |
| [`assets/`](assets/) | Logo, fundos e imagens de produtos em WebP. |
| [`drizzle/`](drizzle/) | Migrações SQL e registro de migrações do D1. |
| [`scripts/`](scripts/) | Build do Worker e validação do pacote. |
| [`.openai/hosting.json`](.openai/hosting.json) | Manifesto da hospedagem no Sites. |
| [`docs/`](docs/) | Manual de operação e guia técnico. |

## Origem e manutenção

O catálogo inicial partiu das fichas de Brasiliano, Valirian e S2M Bebidas do [Site-Grupo-S2M](https://github.com/ChristopherNicolasSMM/Site-Grupo-S2M/tree/2aabe554789fb69bc5edc0aac30342c047ed6599). O repositório versiona código, imagens e catálogo inicial. Alterações comerciais feitas no painel são persistidas no D1 e podem ser levadas para outra base por exportação.
