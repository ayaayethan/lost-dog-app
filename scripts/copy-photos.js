import { cpSync } from 'node:fs';
cpSync(new URL('../lost dog photos/', import.meta.url), new URL('../dist/photos/', import.meta.url), { recursive: true });
