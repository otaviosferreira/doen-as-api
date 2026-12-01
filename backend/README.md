# Backend — Saúde em Dados Brasil

API Node.js + Express para consultar dados públicos diretamente na API de Dados Abertos do Ministério da Saúde.

## Requisitos

- Node.js 20 ou superior
- npm

## Configuração

1. Entre na pasta `backend`.
2. Copie `.env.example` para `.env`.
3. Ajuste `CORS_ORIGIN` para a origem do frontend.
4. Instale dependências com `npm install`.
5. Inicie com `npm run dev`.

O Swagger oficial declara os caminhos dos recursos a partir da raiz do host e não informa `basePath`. Por isso, o valor padrão é `https://apidadosabertos.saude.gov.br`. O endereço `/v1/` informado na atividade serve como referência/documentação, mas o teste real dos recursos retornou HTTP 404 quando esse prefixo foi aplicado. A URL-base pode ser substituída por variável de ambiente sem alteração no código.

## Rotas

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/health` | Verifica se o backend está ativo |
| GET | `/api/doencas` | Lista os conjuntos epidemiológicos integrados |
| GET | `/api/doencas/:slug/dados` | Consulta o endpoint oficial do conjunto |

Slugs disponíveis: `dengue`, `zika`, `chikungunya`, `febre-amarela`, `febre-amarela-epizootias`, `hanseniase`, `leptospirose` e `doenca-de-chagas`.

## Exemplos

```http
GET /api/doencas/dengue/dados?nu_ano=2024&limit=100
GET /api/doencas/hanseniase/dados?nu_ano=2023&sg_uf=BA&limit=50
GET /api/doencas/febre-amarela-epizootias/dados?uf_ocor=BA&ano_ocor=2024
```

Os parâmetros são validados por conjunto conforme o Swagger oficial. Um filtro que não pertence ao endpoint solicitado é rejeitado com HTTP 400.

## Resposta e integridade

A resposta inclui fonte, URL consultada, horário de obtenção, filtros e o conteúdo JSON retornado pela fonte oficial. O backend não converte respostas de doenças diferentes para um esquema presumido e não inventa indicadores. O período de referência é preenchido somente quando um filtro de ano foi enviado; caso contrário, retorna `null`.

Se o Ministério da Saúde estiver indisponível, o backend retorna erro padronizado HTTP 502. Não há fallback para dados simulados.

## Testes

```bash
npm test
```

Para consultar os endpoints oficiais de verdade (sem mocks), execute:

```bash
npm run test:live
```

A automação do GitHub Actions executa os testes unitários e também verifica os endpoints oficiais a cada alteração no backend.

É possível testar apenas um conjunto, por exemplo:

```bash
npm run test:live -- dengue
```

Esse teste depende de conectividade com a API do Ministério da Saúde e retorna falha se a fonte estiver indisponível.

Os testes automatizados usam um serviço externo simulado apenas para verificar o comportamento interno das rotas. Isso não representa nem substitui teste de conectividade com a API oficial.
