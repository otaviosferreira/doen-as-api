# Banco de dados — Saúde em Dados Brasil

O schema oficial deste projeto está em [schema.sql](./schema.sql) e já foi aplicado ao Supabase do projeto `fvjksyalerrobzyfkgiu`.

## Tabelas

- `doencas`: catálogo e metadados dos endpoints oficiais. Contém apenas oito definições de catálogo, sem contagens epidemiológicas fictícias.
- `consultas`: filtros, fonte, URL consultada, período de referência e metadados de cada consulta.
- `historico_consultas`: resumo técnico de cada resposta recebida, sem armazenar microdados.
- `usuarios`: perfil vinculado a `auth.users`, criado/atualizado por trigger quando uma conta Supabase Auth for criada ou tiver e-mail/metadados alterados.

## Segurança

Todas as tabelas do schema `public` têm RLS habilitado.

- `doencas`: leitura pública somente de registros ativos.
- `usuarios`: leitura e atualização do próprio nome para o usuário autenticado; o ID e e-mail são controlados pelo Supabase Auth.
- `consultas` e `historico_consultas`: sem permissões diretas para `anon` e `authenticated`; a escrita/leitura ocorre pelo backend confiável com chave secreta.

A função de sincronização de perfil fica no schema não exposto `app_private`, com `search_path` fixo. Não use `user_metadata` para autorizar acesso.

## Configuração do backend

Defina no ambiente do backend:

- `SUPABASE_URL=https://fvjksyalerrobzyfkgiu.supabase.co`
- `SUPABASE_SECRET_KEY=sb_secret_...` (preferencial)
- ou `SUPABASE_SERVICE_ROLE_KEY` apenas para compatibilidade com a chave legada.

Crie/consulte a Secret API Key no Supabase Dashboard em **Settings → API Keys → Secret keys**. Não a envie em mensagens nem a coloque em arquivos commitados. Em produção, cadastre-a como variável secreta do serviço de hospedagem (Render na etapa de publicação).

## Validação

As migrações `create_saude_em_dados_schema` e `restrict_public_table_privileges` foram aplicadas ao banco remoto. A segunda remove privilégios padrão excessivos de `anon` e `authenticated` e concede somente o acesso mínimo necessário. A validação incluiu a existência das quatro tabelas, RLS, oito linhas de catálogo e uma gravação/leitura/exclusão técnica de uma consulta de teste, sem deixar registros de teste no banco.
