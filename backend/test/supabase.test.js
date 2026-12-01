import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';

test('POST consulta dados oficiais e registra metadados no Supabase', async () => {
  let saved;
  const app = createApp({
    ministerioService: {
      consultar: async (disease, filters) => ({
        source: 'Ministério da Saúde',
        sourceUrl: 'https://apidadosabertos.saude.gov.br/arboviroses/dengue?nu_ano=2024',
        fetchedAt: '2026-12-01T12:00:00.000Z',
        referencePeriod: filters.nu_ano,
        filters,
        data: { dados: [{ nu_ano: '2024' }] }
      })
    },
    supabaseRepository: {
      isConfigured: true,
      registrarConsulta: async (payload) => {
        saved = payload;
        return { id: 'consulta-teste-uuid' };
      },
      listarConsultas: async () => ({ items: [], total: 0, limit: 20, offset: 0 })
    }
  });

  const response = await request(app)
    .post('/api/doencas/dengue/consultas')
    .send({ nu_ano: '2024', limit: '10' });

  assert.equal(response.status, 201);
  assert.equal(response.body.consultationId, 'consulta-teste-uuid');
  assert.equal(saved.disease.slug, 'dengue');
  assert.equal(saved.filters.nu_ano, '2024');
  assert.equal(saved.result.source, 'Ministério da Saúde');
});

test('GET /api/consultas lista histórico com paginação', async () => {
  const app = createApp({
    ministerioService: { consultar: async () => ({}) },
    supabaseRepository: {
      isConfigured: true,
      registrarConsulta: async () => ({ id: 'x' }),
      listarConsultas: async (pagination) => ({ items: [], total: 0, ...pagination })
    }
  });
  const response = await request(app).get('/api/consultas?limit=10&offset=20');
  assert.equal(response.status, 200);
  assert.equal(response.body.limit, 10);
  assert.equal(response.body.offset, 20);
});

test('rejeita paginação inválida do histórico', async () => {
  const app = createApp({
    ministerioService: { consultar: async () => ({}) },
    supabaseRepository: { listarConsultas: async () => ({}) }
  });
  const response = await request(app).get('/api/consultas?limit=500');
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'INVALID_PAGINATION');
});

test('rejeita corpo não-objeto ao registrar consulta', async () => {
  const app = createApp({
    ministerioService: { consultar: async () => ({}) },
    supabaseRepository: { registrarConsulta: async () => ({ id: 'x' }) }
  });
  const response = await request(app)
    .post('/api/doencas/dengue/consultas')
    .send(['nu_ano', '2024']);
  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, 'INVALID_REQUEST_BODY');
});

test('retorna 503 quando o Supabase não está configurado', async () => {
  const app = createApp({
    ministerioService: { consultar: async () => { throw new Error('não deveria consultar a fonte'); } },
    supabaseRepository: {
      isConfigured: false,
      registrarConsulta: async () => ({ id: 'x' }),
      listarConsultas: async () => ({ items: [], total: 0 })
    }
  });
  const response = await request(app)
    .post('/api/doencas/dengue/consultas')
    .send({ nu_ano: '2024' });
  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, 'SUPABASE_NOT_CONFIGURED');
});
