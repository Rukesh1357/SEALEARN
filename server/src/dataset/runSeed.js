import '../db.js';
import { runSeed } from './seedGraphRAG.js';

runSeed()
  .then((r) => {
    console.log('Seed complete:', r);
    process.exit(0);
  })
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  });
