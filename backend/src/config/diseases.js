const commonPaging = ['limit', 'offset', 'pagina'];

export const diseases = {
  dengue: {
    slug: 'dengue',
    name: 'Dengue',
    category: 'Arboviroses',
    endpoint: '/arboviroses/dengue',
    allowedParams: ['nu_ano', 'id_municip', 'campos', ...commonPaging],
    reference: 'Notificações de dengue por ano e município'
  },
  zika: {
    slug: 'zika',
    name: 'Zika',
    category: 'Arboviroses',
    endpoint: '/arboviroses/zikavirus',
    allowedParams: ['nu_ano', 'id_municip', 'campos', ...commonPaging],
    reference: 'Notificações de Zika por ano e município'
  },
  chikungunya: {
    slug: 'chikungunya',
    name: 'Chikungunya',
    category: 'Arboviroses',
    endpoint: '/arboviroses/chikungunya',
    allowedParams: ['nu_ano', 'id_municip', 'campos', ...commonPaging],
    reference: 'Notificações de chikungunya por ano e município'
  },
  'febre-amarela': {
    slug: 'febre-amarela',
    name: 'Febre amarela (humanos e primatas não humanos)',
    category: 'Arboviroses',
    endpoint: '/arboviroses/febre-amarela-humanos-primatas-nao-humanos',
    allowedParams: [...commonPaging],
    reference: 'Notificações suspeitas em humanos e primatas não humanos'
  },
  'febre-amarela-epizootias': {
    slug: 'febre-amarela-epizootias',
    name: 'Febre amarela — epizootias',
    category: 'Arboviroses',
    endpoint: '/arboviroses/febre-amarela-epzootias',
    allowedParams: ['macrorreg_ocor', 'uf_ocor', 'mes_ocor', 'ano_ocor', ...commonPaging],
    reference: 'Ocorrências de epizootias por local e período'
  },
  hanseniase: {
    slug: 'hanseniase',
    name: 'Hanseníase',
    category: 'Vigilância e Meio Ambiente',
    endpoint: '/vigilancia-e-meio-ambiente/sinan-hanseniase',
    allowedParams: ['nu_ano', 'sg_uf', 'id_municip', 'campos', ...commonPaging],
    reference: 'Microdados de notificações de hanseníase do Sinan'
  },
  leptospirose: {
    slug: 'leptospirose',
    name: 'Leptospirose',
    category: 'Vigilância e Meio Ambiente',
    endpoint: '/vigilancia-e-meio-ambiente/sinan-leptospirose',
    allowedParams: ['nu_ano', 'sg_uf', 'id_municip', 'campos', ...commonPaging],
    reference: 'Microdados de notificações de leptospirose do Sinan'
  },
  'doenca-de-chagas': {
    slug: 'doenca-de-chagas',
    name: 'Doença de Chagas aguda',
    category: 'Vigilância e Meio Ambiente',
    endpoint: '/vigilancia-e-meio-ambiente/sinan-doenca-chagas',
    allowedParams: ['nu_ano', 'sg_uf', 'id_municip', 'campos', ...commonPaging],
    reference: 'Microdados de notificações de doença de Chagas aguda do Sinan'
  }
};

export function validateDiseaseFilters(disease, query) {
  const filters = {};
  // Remove parâmetros de rastreamento adicionados por navegadores e plataformas ao abrir links.
  const trackingParams = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']);
  const cleanQuery = Object.fromEntries(Object.entries(query).filter(([key]) => !trackingParams.has(key) && !key.startsWith('utm_')));
  const unknown = Object.keys(cleanQuery).filter((key) => !disease.allowedParams.includes(key));
  if (unknown.length) {
    const error = new Error('Parâmetro(s) não aceito(s) para este conjunto: ' + unknown.join(', '));
    error.statusCode = 400;
    error.code = 'INVALID_FILTER';
    throw error;
  }

  for (const [key, raw] of Object.entries(cleanQuery)) {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 500) {
      const error = new Error('Valor inválido para o parâmetro ' + key + '.');
      error.statusCode = 400;
      error.code = 'INVALID_FILTER';
      throw error;
    }
    filters[key] = raw.trim();
  }

  if (filters.nu_ano && !/^\d{4}$/.test(filters.nu_ano)) {
    throw invalid('nu_ano deve conter um ano com quatro dígitos.');
  }
  if (filters.sg_uf) {
    filters.sg_uf = filters.sg_uf.toUpperCase();
    if (!/^[A-Z]{2}$/.test(filters.sg_uf)) throw invalid('sg_uf deve conter a sigla de uma UF.');
  }
  if (filters.id_municip && !/^\d{1,7}$/.test(filters.id_municip)) {
    throw invalid('id_municip deve conter somente o código numérico do município.');
  }
  if (filters.uf_ocor) {
    filters.uf_ocor = filters.uf_ocor.toUpperCase();
    if (!/^[A-Z]{2}$/.test(filters.uf_ocor)) throw invalid('uf_ocor deve conter a sigla de uma UF.');
  }
  if (filters.mes_ocor && (!/^\d{1,2}$/.test(filters.mes_ocor) || Number(filters.mes_ocor) < 1 || Number(filters.mes_ocor) > 12)) {
    throw invalid('mes_ocor deve estar entre 1 e 12.');
  }
  if (filters.ano_ocor && !/^\d{4}$/.test(filters.ano_ocor)) {
    throw invalid('ano_ocor deve conter um ano com quatro dígitos.');
  }
  for (const key of ['limit', 'offset', 'pagina']) {
    if (filters[key] !== undefined && !/^\d+$/.test(filters[key])) throw invalid(key + ' deve ser um número inteiro.');
  }
  if (filters.limit !== undefined && (Number(filters.limit) < 1 || Number(filters.limit) > 1000)) {
    throw invalid('limit deve estar entre 1 e 1000, conforme a documentação da API.');
  }
  if (filters.offset !== undefined && Number(filters.offset) < 0) throw invalid('offset não pode ser negativo.');
  if (filters.pagina !== undefined && Number(filters.pagina) < 1) throw invalid('pagina deve ser maior ou igual a 1.');
  if (filters.campos) {
    const fields = filters.campos.split(',').map((field) => field.trim()).filter(Boolean);
    if (!fields.length || fields.length > 50 || fields.some((field) => !/^[a-zA-Z0-9_]+$/.test(field))) {
      throw invalid('campos deve ser uma lista de até 50 nomes de campos separados por vírgula.');
    }
    filters.campos = fields.join(',');
  }

  return filters;
}

function invalid(message) {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = 'INVALID_FILTER';
  return error;
}
