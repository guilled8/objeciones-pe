import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarEsquema } from '../src/datos/esquema-json.js';
import { validarCaso } from '../src/datos/validador.js';
import { caso1, casos, catalogo, esquema, indice } from './ayuda.js';

for (const { nombre, caso } of casos) {
  test(`caso válido: ${nombre}`, () => {
    assert.deepEqual(validarCaso(caso, esquema), []);
    assert.equal(`${caso.id}.json`, nombre);
  });
}

test('el índice coincide con los casos', () => {
  const datos = ({ id, titulo, nivel, rol_usuario }, turnos) => ({ id, titulo, nivel, rol_usuario, turnos });
  assert.deepEqual(
    indice.casos.map((c) => datos(c, c.turnos)).sort((a, b) => a.id.localeCompare(b.id)),
    casos.map(({ caso }) => datos(caso, caso.turnos.length)).sort((a, b) => a.id.localeCompare(b.id)),
  );
});

test('entre todos los casos, cada causal es la principal al menos una vez', () => {
  const usadas = new Set(casos.flatMap(({ caso }) => caso.turnos.map((t) => t.causal_principal)));
  assert.deepEqual(catalogo.causales.map((c) => c.codigo).filter((codigo) => !usadas.has(codigo)), []);
});

test('el catálogo y el esquema tienen las mismas 12 causales', () => {
  const codigos = catalogo.causales.map((c) => c.codigo);
  assert.equal(codigos.length, 12);
  assert.deepEqual([...codigos].sort(), [...esquema.$defs.causal.enum].sort());
});

// Cada alteración rompe una regla y debe detectarse.
const alteraciones = [
  ['falta un campo', (c) => { delete c.turnos[0].explicacion; }, /falta "explicacion"/],
  ['campo desconocido', (c) => { c.turnos[0].pista = 'x'; }, /"pista" no está permitida/],
  ['causal inexistente', (c) => { c.turnos[1].causal_principal = 'rara'; }, /causal_principal/],
  ['pregunta válida con causal', (c) => { c.turnos[2].causal_principal = 'ambigua'; }, /debe ser null/],
  ['objetable sin causal', (c) => { c.turnos[0].causal_principal = null; }, /causal_principal/],
  ['decisión del juez incoherente', (c) => { c.turnos[0].decision_juez.resultado = 'no_ha_lugar'; }, /ha_lugar/],
  ['admite pase sin datos del pase', (c) => { c.turnos[1].pase_tactico = null; }, /pase_tactico/],
  ['duda sin la marca [VERIFICAR]', (c) => { c.turnos[0].base.verificar = ['Es dudoso']; }, /no cumple el formato/],
  ['base legal expresa sin norma expresa', (c) => { c.turnos[1].base.normas[0].relacion = 'apoyo'; }, /falta un elemento/],
  ['menos de 8 turnos', (c) => { c.turnos.length = 7; }, /al menos 8/],
  ['acusado ofrecido por una parte', (c) => { c.declarantes[0].ofrecido_por = 'defensa'; }, /ofrecido_por/],
  ['demasiadas preguntas válidas', (c) => { c.turnos.splice(0, 2); }, /50 %/],
  ['tipo de examen equivocado', (c) => { c.turnos[2].tipo_examen = 'contrainterrogatorio'; }, /tipo de examen/],
  ['referencia inexistente', (c) => { c.turnos[0].referencias = ['nada']; }, /no existe/],
  ['turno repetido', (c) => { c.turnos[1].id = 't01'; }, /turno repetido/],
  ['modelo que no cumple sus conceptos', (c) => { c.turnos[3].fundamento_modelo = 'Me opongo a esa pregunta.'; }, /el modelo de fundamento/],
  ['opción débil que calificaría como válida', (c) => { c.turnos[3].opciones_fundamento[1].texto = c.turnos[3].fundamento_modelo; }, /califica distinto/],
];
for (const [descripcion, alterar, mensaje] of alteraciones) {
  test(`validador detecta: ${descripcion}`, () => {
    const copia = structuredClone(caso1);
    alterar(copia);
    assert.match(validarCaso(copia, esquema).join('\n'), mensaje);
  });
}

test('el validador falla ante una regla de JSON Schema que no conoce', () => {
  assert.throws(() => validarEsquema({ uniqueItems: true }, []), /no implementada/);
});
