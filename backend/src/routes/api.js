import { Router } from 'express';
import { diseases, validateDiseaseFilters } from '../config/diseases.js';

export function createApiRouter({ ministerioService }) {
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
      const disease = diseases[req.params.slug];
      if (!disease) {
        const error = new Error('Conjunto de dados não encontrado.');
        error.statusCode = 404;
        error.code = 'DISEASE_NOT_FOUND';
        throw error;
      }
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

  return router;
}
