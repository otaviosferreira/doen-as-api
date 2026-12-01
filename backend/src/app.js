import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createApiRouter } from './routes/api.js';
import { createMinisterioSaudeService } from './services/ministerioSaude.js';
import { createSupabaseRepository } from './repositories/supabaseRepository.js';

export function createApp({
  ministerioService = createMinisterioSaudeService(),
  supabaseRepository = createSupabaseRepository()
} = {}) {
  const app = express();
  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) return callback(null, true);
      const error = new Error('Origem não autorizada pelo CORS.');
      error.statusCode = 403;
      error.code = 'CORS_ORIGIN_DENIED';
      return callback(error);
    }
  }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    res.json({ name: 'Saúde em Dados Brasil API', docs: '/api/doencas', health: '/api/health' });
  });
  app.use('/api', createApiRouter({ ministerioService, supabaseRepository }));

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'ROUTE_NOT_FOUND', message: 'Rota não encontrada.' } });
  });

  app.use((error, _req, res, _next) => {
    const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
    if (status >= 500) console.error('[API]', error.code || error.name, error.message);
    res.status(status).json({
      error: {
        code: error.code || 'INTERNAL_SERVER_ERROR',
        message: status >= 500 ? 'Não foi possível concluir a solicitação. Tente novamente mais tarde.' : error.message
      }
    });
  });

  return app;
}
