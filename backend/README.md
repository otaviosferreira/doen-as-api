# Backend — Saúde em Dados Brasil

API Node.js + Express para consultar dados públicos diretamente na API de Dados Abertos do Ministério da Saúde e registrar metadados das consultas no Supabase PostgreSQL.

## Requisitos

- Node.js 20 ou superior
- npm

## Configuração

1. Entre na pasta `backend`.
2. Copie `.env.example` para `.env`.
3. Preencha `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente local.
4. Ajuste `CORS_ORIGIN` para a origem do frontend.
5. Instale dependências com `npm install`.
6. Inicie com `npm run dev`.

**Segurança:** a chave `SUPABASE_SERVICE_ROLE_KEY` é secreta, fica somente no backend e nunca deve ser enviada ao frontend nem commitada no GitHub. O backend usa o cliente administrativo para persistência; o RLS continua habilitado e o acesso direto às tabelas de consultas não é concedido a `anon`/ `authenticated`.

O Swagger oficial declara os caminhos dos recursos a partir da raiz do host e não informa `basePath`. Por isso, o valor padrão da API é `https://apidadosabertos.saude.gov.br`.

## Rotas

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | Verifica o backend |
| GET | `/api/doencas` | Lista doenças disponíveis |
| GET | `/api/doencas/:slug/dados` | Consulta dados oficiais sem persistir |
| POST | `/api/doencas/:slug/consultas` | Consulta dados oficiais e registra metadados no Supabase |
| GET | `/api/consultas` | Lista o histórico paginado |

Exemplo de registro de consulta:

```http
POST /api/doencas/dengue/consultas
Content-Type: application/json

{ "nu_ano": "2024", "limit": "100" }
```

A tabela `consultas` armazena filtros, fonte, URL oficial, período de referência e contagem somente quando a resposta é efetivamente um array. `historico_consultas` armazena resumo técnico da resposta (tipo, campos superiores e quantidade quando conhecida), não os microdados. A aplicação não presume formato uniforme entre endpoints.

## Testes

```bash
npm test
npm run test:live
```

Os testes de rota usam repositório injetado. A verificação real do esquema e da persistência no banco é executada com consultas de validação no projeto Supabase.
