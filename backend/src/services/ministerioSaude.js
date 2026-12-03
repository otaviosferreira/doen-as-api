export class MinisterioSaudeError extends Error {
  constructor(message, statusCode = 502, code = 'MINISTERIO_API_ERROR') {
    super(message);
    this.name = 'MinisterioSaudeError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function createMinisterioSaudeService({
  baseUrl = process.env.MINISTERIO_SAUDE_API_URL || 'https://apidadosabertos.saude.gov.br/v1',
  fetchImpl = globalThis.fetch,
  timeoutMs = Number(process.env.API_TIMEOUT_MS || 20000)
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('A função fetch não está disponível neste ambiente.');

  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';

  return {
    async consultar(disease, filters = {}) {
      const url = new URL(disease.endpoint.replace(/^\//, ''), normalizedBase);
      for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, value);

      let response;
      try {
        response = await fetchImpl(url, {
          method: 'GET',
          headers: { Accept: 'application/json', 'User-Agent': 'SaudeEmDadosBrasil/1.0' },
          signal: AbortSignal.timeout(timeoutMs)
        });
      } catch (error) {
        const timedOut = error && error.name === 'TimeoutError';
        throw new MinisterioSaudeError(
          timedOut ? 'A API do Ministério da Saúde excedeu o tempo limite.' : 'Não foi possível conectar à API do Ministério da Saúde.',
          502,
          timedOut ? 'MINISTERIO_API_TIMEOUT' : 'MINISTERIO_API_UNAVAILABLE'
        );
      }

      const raw = await response.text();
      if (!response.ok) {
        if (response.status === 400) {
          throw new MinisterioSaudeError(
            'A API oficial rejeitou os filtros ou campos informados. Confira os parâmetros documentados para este conjunto.',
            400,
            'MINISTERIO_API_INVALID_FILTERS'
          );
        }
        throw new MinisterioSaudeError(
          'A API do Ministério da Saúde respondeu com HTTP ' + response.status + '.',
          502,
          'MINISTERIO_API_HTTP_ERROR'
        );
      }

      let data;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        throw new MinisterioSaudeError('A API retornou um conteúdo que não é JSON válido.', 502, 'MINISTERIO_API_INVALID_JSON');
      }

      return {
        source: 'Ministério da Saúde — API de Dados Abertos',
        sourceUrl: url.toString(),
        fetchedAt: new Date().toISOString(),
        referencePeriod: filters.nu_ano || filters.ano_ocor || null,
        filters,
        data
      };
    }
  };
}
