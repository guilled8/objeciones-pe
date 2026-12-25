// Datos compartidos por las pruebas.
import { readFileSync, readdirSync } from 'node:fs';

const leer = (ruta) => JSON.parse(readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8'));

export const esquema = leer('schemas/caso.schema.json');
export const catalogo = leer('data/causales.json');
export const indice = leer('data/indice.json');
export const casos = readdirSync(new URL('../data/casos/', import.meta.url))
  .filter((nombre) => nombre.endsWith('.json'))
  .map((nombre) => ({ nombre, caso: leer(`data/casos/${nombre}`) }));
export const caso1 = casos.find(({ caso }) => caso.id === 'caso-01-paradero-los-cedros').caso;
export const turno = (id) => caso1.turnos.find((t) => t.id === id);
export const texto = (valor) => ({ tipo: 'texto', texto: valor });
export const opcion = (id) => ({ tipo: 'opcion', id });
