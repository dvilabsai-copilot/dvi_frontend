import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontend = fileURLToPath(new URL('../src/services/elasticSmartAddContract.ts', import.meta.url));
const backend = resolve(process.argv[2] ?? '../api.dvi.travel', 'src/modules/itineraries/services/elastic-contract.ts');
const types = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
assert.equal(types(frontend), types(backend), 'Elastic V3 types differ. Copy the reviewed backend contract before release.');
console.log('Elastic V3 backend and frontend contract matches.');
