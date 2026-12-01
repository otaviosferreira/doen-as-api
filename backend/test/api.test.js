import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('GET /api/health retorna status ok', async () => {
  const app = createApp({ ministerioService: { consultar: async () => ({}) } });
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
});

test('GET /api/doencas lista os conjuntos configurados', async () => {
  const app = createApp({ ministerioService: { consultar: async () => ({}) } });
  const response = await request(app).get('/api/doencas');
  assert.equal(response.status, 200);
  assert.ok(response.body.items.some((item) => item.slug === 'dengue'));
  assert.ok(response.body.items.some((item) => item.slug === 'hanseniase'));
});

test('rejeita filtro não documentado para dengue', async () => {
  const app = createApp({ ministerioService: { consultar: async () => ({}) } });
  const response = await request(app).get('/api/doencas/dengue/dados?uf=BA');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'INVALID_FILTER');
});

test('rejeita slug inexistente', async () => {
  const app = createApp({ ministerioService: { consultar: async () => ({}) } });
  const response = await request(app).get('/api/doencas/inventada/dados');
  assert.equal(response.status, 404);
});

test('consulta dengue chama serviço e preserva dados oficiais', async () => {
  let received;
  const app = createApp({
    ministerioService: {
      consultar: async (disease, filters) => {
        received = { disease, filters };
        return { source: 'Ministério da Saúde', data: [{ nu_ano: '2024' }] };
      }
    }
  });
  const response = await request(app).get('/api/doencas/dengue/dados?nu_ano=2024&limit=5');
  assert.equal(response.status, 200);
  assert.equal(received.disease.endpoint, '/arboviroses/dengue');
  assert.equal(received.filters.nu_ano, '2024');
  assert.equal(response.body.data[0].nu_ano, '2024');
});

test('rejeita ano em formato inválido', async () => {
  const app = createApp({ ministerioService: { consultar: async () => ({}) } });
  const response = await request(app).get('/api/doencas/dengue/dados?nu_ano=24');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'INVALID_FILTER');
});

test('retorna erro padronizado quando serviço externo falha', async () => {
  const app = createApp({
    ministerioService: {
      consultar: async () => {
        const error = new Error('falha de conexão');
        error.statusCode = 502;
        error.code = 'MINISTERIO_API_UNAVAILABLE';
        throw error;
      }
    }
  });
  const response = await request(app).get('/api/doencas/dengue/dados');
  assert.equal(response.status, 502);
  assert.equal(response.body.error.code, 'MINISTERIO_API_UNAVAILABLE');
  assert.match(response.body.error.message, /Tente novamente/);
});
