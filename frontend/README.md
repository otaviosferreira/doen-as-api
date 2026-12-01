# Frontend — Saúde em Dados Brasil

Interface React + Vite para consulta e visualização de dados públicos epidemiológicos.

## Requisitos
- Node.js 20+
- npm

## Instalação local
1. Entre nesta pasta: `cd frontend`
2. Instale as dependências: `npm install`
3. Copie `.env.example` para `.env`
4. Ajuste `VITE_API_BASE_URL` para a URL do backend (local ou Render).
5. Inicie: `npm run dev`

## Build
`npm run build`

O resultado de produção é gerado em `dist/`.

## Integração
O frontend consome:
- `GET /api/doencas`
- `POST /api/doencas/:slug/consultas`
- `GET /api/consultas`

A chave secreta do Supabase nunca deve ser colocada no frontend. O navegador conversa somente com o backend. As consultas exibidas vêm da API oficial; a interface não cria dados epidemiológicos simulados.

## Observação
Os campos de filtro variam conforme o conjunto de dados. A interface envia somente os parâmetros implementados para cada slug pelo backend. Os gráficos são apresentados quando a resposta contém campos numéricos adequados; caso contrário, os dados são mostrados em tabela ou uma mensagem de ausência de registros é exibida.
