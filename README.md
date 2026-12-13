# Desapega de Casa

Classificados responsivo para publicar itens de casa com várias fotos, preço, categoria, descrição e contato por WhatsApp. O site usa Supabase Postgres para os anúncios e Supabase Storage para as fotos.

## Configurar o Supabase

1. No projeto `evekfeywdbwylkmeoklq`, abra o **SQL Editor**.
2. Abra [supabase/schema.sql](supabase/schema.sql), copie tudo e execute no SQL Editor. Isso cria a tabela, as regras RLS, as funções de publicação/gerenciamento e o bucket público de fotos.
3. No painel, abra **Project Settings → API Keys** e copie a chave pública `anon` ou `publishable`. Não use nem envie `service_role` ou uma chave `secret`.
4. Cole a chave em `supabase-config.js`, na variável `SUPABASE_ANON_KEY`. A URL do projeto já está preenchida.
5. O workflow do GitHub Pages publica a mudança automaticamente. Depois atualize o site.

A chave anon/publishable é usada no navegador; as permissões são limitadas pelas regras RLS do SQL. Anúncios e fotos são públicos. Quem publica consegue gerenciar os próprios anúncios apenas no navegador usado para publicar, pois o código de gerenciamento fica no armazenamento local.

