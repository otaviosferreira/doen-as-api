import 'dotenv/config';
import { diseases } from '../src/config/diseases.js';
import { createMinisterioSaudeService } from '../src/services/ministerioSaude.js';

const service = createMinisterioSaudeService();
const requestedSlug = process.argv[2];
const selected = requestedSlug ? [diseases[requestedSlug]].filter(Boolean) : Object.values(diseases);

if (!selected.length) {
  console.error('Slug inválido. Consulte GET /api/doencas para ver os conjuntos disponíveis.');
  process.exit(1);
}

let failed = 0;
for (const disease of selected) {
  try {
    const result = await service.consultar(disease, { limit: '1' });
    const shape = Array.isArray(result.data) ? 'array' : result.data === null ? 'null' : typeof result.data;
    console.log('OK  ' + disease.slug + ' | resposta: ' + shape + ' | ' + result.sourceUrl);
  } catch (error) {
    failed += 1;
    console.error('ERRO ' + disease.slug + ' | ' + error.code + ' | ' + error.message);
  }
}

console.log('Resultado: ' + (selected.length - failed) + '/' + selected.length + ' endpoints responderam.');
if (failed) process.exitCode = 1;
