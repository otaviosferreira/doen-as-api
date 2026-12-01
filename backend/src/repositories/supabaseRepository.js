import { createSupabaseAdmin } from '../config/supabase.js';

export class SupabaseRepositoryError extends Error {
  constructor(message, code = 'SUPABASE_DATABASE_ERROR', statusCode = 503) {
    super(message);
    this.name = 'SupabaseRepositoryError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function summarizeResult(result) {
  const data = result?.data;
  const isObject = data !== null && typeof data === 'object' && !Array.isArray(data);

  return {
    tipo_resposta: Array.isArray(data) ? 'array' : data === null ? 'null' : typeof data,
    quantidade_registros: Array.isArray(data) ? data.length : null,
    campos_superiores: isObject ? Object.keys(data) : [],
    fonte: result?.source || null,
    url_fonte: result?.sourceUrl || null,
    obtido_em: result?.fetchedAt || null,
    periodo_referencia: result?.referencePeriod || null
  };
}

export function createSupabaseRepository({ client = createSupabaseAdmin() } = {}) {
  const isConfigured = Boolean(client);

  function requireClient() {
    if (!client) {
      throw new SupabaseRepositoryError(
        'Supabase não configurado. Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no ambiente do backend.',
        'SUPABASE_NOT_CONFIGURED',
        503
      );
    }
    return client;
  }

  return {
    isConfigured,

    async registrarConsulta({ disease, filters, result, userId = null }) {
      const db = requireClient();
      const { data: diseaseRow, error: diseaseError } = await db
        .from('doencas')
        .select('id')
        .eq('slug', disease.slug)
        .single();

      if (diseaseError || !diseaseRow) {
        throw new SupabaseRepositoryError(
          'Não foi possível localizar a doença no catálogo do Supabase.',
          'SUPABASE_DISEASE_NOT_FOUND'
        );
      }

      const year = filters.nu_ano || filters.ano_ocor;
      const { data: consultation, error: consultationError } = await db
        .from('consultas')
        .insert({
          doenca_id: diseaseRow.id,
          usuario_id: userId,
          uf: filters.sg_uf || filters.uf_ocor || null,
          municipio: filters.id_municip || null,
          ano: year ? Number(year) : null,
          quantidade_registros: Array.isArray(result.data) ? result.data.length : null,
          parametros: filters,
          fonte: result.source,
          url_fonte: result.sourceUrl,
          periodo_referencia: result.referencePeriod
        })
        .select('id')
        .single();

      if (consultationError || !consultation) {
        throw new SupabaseRepositoryError(
          'Não foi possível salvar os metadados da consulta no Supabase.',
          'SUPABASE_INSERT_CONSULTA_FAILED'
        );
      }

      const { error: historyError } = await db
        .from('historico_consultas')
        .insert({
          consulta_id: consultation.id,
          parametros: filters,
          resultado_resumido: summarizeResult(result),
          status_origem: 200
        });

      if (historyError) {
        // Compensação: evita manter uma consulta sem o respectivo histórico.
        await db.from('consultas').delete().eq('id', consultation.id);
        throw new SupabaseRepositoryError(
          'A consulta foi recebida, mas o histórico não pôde ser salvo.',
          'SUPABASE_INSERT_HISTORY_FAILED'
        );
      }

      return { id: consultation.id };
    },

    async listarConsultas({ limit = 20, offset = 0 } = {}) {
      const db = requireClient();
      const { data, error, count } = await db
        .from('consultas')
        .select(
          'id, uf, municipio, ano, quantidade_registros, parametros, fonte, url_fonte, periodo_referencia, created_at, doencas(nome, slug), historico_consultas(id, resultado_resumido, created_at)',
          { count: 'exact' }
        )
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        throw new SupabaseRepositoryError(
          'Não foi possível consultar o histórico no Supabase.',
          'SUPABASE_LIST_HISTORY_FAILED'
        );
      }

      return { items: data || [], total: count || 0, limit, offset };
    }
  };
}
