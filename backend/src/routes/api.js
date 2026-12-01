import { Router } from 'express';
import { diseases, validateDiseaseFilters } from '../config/diseases.js';

function parsePagination(query) {
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  const offset = query.offset === undefined ? 0 : Number(query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    const error = new Error('limit deve ser um inteiro entre 1 e 100.');
    error.statusCode = 400;
    error.code = 'INVALID_PAGINATION';
    throw error;
  }
  if (!Number.isInteger(offset) || offset < 0) {
    const error = new Error('offset deve ser um inteiro maior ou igual a zero.');
    error.statusCode = 400;
    error.code = 'INVALID_PAGINATION';
    throw error;
  }
  return { limit, offset };
}

function getDiseaseOrThrow(slug) {
  const disease = diseases[slug];
  if (!disease) {
    const error = new Error('Conjunto de dados não encontrado.');
    error.statusCode = 404;
    error.code = 'DISEASE_NOT_FOUND';
    throw error;
  }
  return disease;
}

export function createApiRouter({ ministerioService, supabaseRepository }) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Saúde em Dados Brasil API', timestamp: new Date().toISOString() });
  });

  router.get('/doencas', (_req, res) => {
    res.json({
      source: 'Catálogo de endpoints documentados na API oficial do Ministério da Saúde',
      items: Object.values(diseases).map(({ slug, name, category, endpoint, reference }) => ({
        slug, name, category, endpoint, reference
      }))
    });
  });

  router.get('/doencas/:slug/dados', async (req, res, next) => {
    try {
      const disease = getDiseaseOrThrow(req.params.slug);
      const filters = validateDiseaseFilters(disease, req.query);
      const result = await ministerioService.consultar(disease, filters);
      res.json({
        disease: { slug: disease.slug, name: disease.name, category: disease.category },
        endpoint: disease.endpoint,
        ...result
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/doencas/:slug/consultas', async (req, res, next) => {
    try {
      const disease = getDiseaseOrThrow(req.params.slug);
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        const error = new Error('Envie os filtros em um objeto JSON.');
        error.statusCode = 400;
        error.code = 'INVALID_REQUEST_BODY';
        throw error;
      }
      if (!supabaseRepository?.isConfigured) {
        const error = new Error('A persistência ainda não está configurada no backend. Defina SUPABASE_URL e SUPABASE_SECRET_KEY.');
        error.statusCode = 503;
        error.code = 'SUPABASE_NOT_CONFIGURED';
        throw error;
      }
      const filters = validateDiseaseFilters(disease, req.body);
      const result = await ministerioService.consultar(disease, filters);
      const saved = await supabaseRepository.registrarConsulta({ disease, filters, result });
      res.status(201).json({
        consultationId: saved.id,
        disease: { slug: disease.slug, name: disease.name, category: disease.category },
        endpoint: disease.endpoint,
        ...result
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/consultas', async (req, res, next) => {
    try {
      const pagination = parsePagination(req.query);
      const history = await supabaseRepository.listarConsultas(pagination);
      res.json(history);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
