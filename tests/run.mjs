// Roda todos os testes em sequência e falha se algum falhar.
import { spawnSync } from 'child_process';
import path from 'path'; import { fileURLToPath } from 'url';
const dir = path.dirname(fileURLToPath(import.meta.url));
let failed = 0;
for (const t of ['nav', 'brain', 'critters', 'api', 'smoke']) { const r = spawnSync(process.execPath, [path.join(dir, t + '.test.mjs')], { stdio: 'inherit' }); if (r.status !== 0) failed++; }
process.exit(failed ? 1 : 0);
