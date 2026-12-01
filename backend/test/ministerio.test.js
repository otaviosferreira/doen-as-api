import test from 'node:test';
import assert from 'node:assert/strict';
import { createMinisterioSaudeService } from '../src/services/ministerioSaude.js';

test('monta URL com prefixo v1, endpoint e filtros', async () => {
  let requestedUrl;
  const service = createMinisterioSaudeService({
    baseUrl: 'https://apidadosabertos.saude.gov.br/v1',
    fetchImpl: async (url) => {
      requestedUrl = new URL(url);
      return new Response(JSON.stringify([{ nu_ano: '2024' }]), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      });
    }
  });

  const result = await service.consultar(
    { endpoint: '/arboviroses/dengue' },
    { nu_ano: '2024', limit: '5' }
  );

  assert.equal(requestedUrl.pathname, '/v1/arboviroses/dengue');
  assert.equal(requestedUrl.searchParams.get('nu_ano'), '2024');
  assert.equal(requestedUrl.searchParams.get('limit'), '5');
  assert.equal(result.data[0].nu_ano, '2024');
  assert.equal(result.source, 'Ministério da Saúde — API de Dados Abertos');
});

test('transforma indisponibilidade da fonte em erro padronizado', async () => {
  const service = createMinisterioSaudeService({
    fetchImpl: async () => { throw new TypeError('network down'); }
  });
  await assert.rejects(
    service.consultar({ endpoint: '/arboviroses/dengue' }, {}),
    (error) => error.code === 'MINISTERIO_API_UNAVAILABLE' && error.statusCode === 502
  );
});

test('transforma resposta HTTP não-2xx em erro padronizado', async () => {
  const service = createMinisterioSaudeService({
    fetchImpl: async () => new Response('not found', { status: 404 })
  });
  await assert.rejects(
    service.consultar({ endpoint: '/arboviroses/dengue' }, {}),
    (error) => error.code === 'MINISTERIO_API_HTTP_ERROR' && error.statusCode === 502
  );
});
