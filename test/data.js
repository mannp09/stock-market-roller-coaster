import { readFileSync } from 'node:fs';
import { readMarket } from '../src/core/market.js';

const read = (name) => readFileSync(new URL(`../data/${name}`, import.meta.url));
const bytes = read('companies.bin');
export const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
export const json = JSON.parse(read('market.json'));
export const market = readMarket(json, buffer);
export const on = (iso) => market.days.indexOf(iso);
