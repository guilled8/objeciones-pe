import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calificar, resolverJuez, siguientePaso } from '../src/motor/puntaje.js';
import { turno } from './ayuda.js';

const OBJETABLE = turno('t05'); // especulativa_opinion; alternativa: falta_fundamento; sin pase
const CON_PASE = turno('t02'); // repetitiva; admite pase
const VALIDA = turno('t03');

const tabla = [
  // [descripción, turno, jugada, puntos sin temporizador, puntos si decidió a tiempo, categoría]
  ['causal y fundamento correctos', OBJETABLE, { decision: 'objetar', causal: 'especulativa_opinion', calidad: 'valido' }, 15, 18, 'objecion_completa'],
  ['causal alternativa y fundamento correctos', OBJETABLE, { decision: 'objetar', causal: 'falta_fundamento', calidad: 'valido' }, 15, 18, 'objecion_completa'],
  ['causal correcta, fundamento débil', OBJETABLE, { decision: 'objetar', causal: 'especulativa_opinion', calidad: 'debil' }, 8, 8, 'fundamento_debil'],
  ['causal correcta, fundamento inválido', OBJETABLE, { decision: 'objetar', causal: 'especulativa_opinion', calidad: 'invalido' }, 8, 8, 'fundamento_debil'],
  ['causal errónea', OBJETABLE, { decision: 'objetar', causal: 'compuesta' }, 3, 3, 'causal_erronea'],
  ['causal errónea aunque se envíe un fundamento válido', OBJETABLE, { decision: 'objetar', causal: 'compuesta', calidad: 'valido' }, 3, 3, 'causal_erronea'],
  ['objetable sin objetar', OBJETABLE, { decision: 'no_objetar' }, -10, -10, 'omision'],
  ['válida sin objetar', VALIDA, { decision: 'no_objetar' }, 10, 10, 'valida_respetada'],
  ['válida objetada', VALIDA, { decision: 'objetar', causal: 'ambigua' }, -8, -8, 'objecion_indebida'],
  ['pase admitido, justificación válida', CON_PASE, { decision: 'pase_tactico', calidad: 'valido' }, 10, 10, 'pase_valido'],
  ['pase admitido, justificación débil', CON_PASE, { decision: 'pase_tactico', calidad: 'debil' }, 3, 3, 'pase_debil'],
  ['pase admitido, justificación inválida', CON_PASE, { decision: 'pase_tactico', calidad: 'invalido' }, 3, 3, 'pase_debil'],
  ['pase no admitido en objetable', OBJETABLE, { decision: 'pase_tactico' }, -10, -10, 'omision'],
  ['pase en válida cuenta como no objetar', VALIDA, { decision: 'pase_tactico' }, 10, 10, 'valida_respetada'],
  ['un turno que admite pase también se puede objetar', CON_PASE, { decision: 'objetar', causal: 'repetitiva', calidad: 'valido' }, 15, 18, 'objecion_completa'],
  ['no objetar no equivale a un pase táctico', CON_PASE, { decision: 'no_objetar' }, -10, -10, 'omision'],
];

for (const [descripcion, t, jugada, puntos, puntosATiempo, categoria] of tabla) {
  test(`puntaje: ${descripcion}`, () => {
    const normal = calificar(t, jugada);
    assert.equal(normal.puntos, puntos);
    assert.equal(normal.bonus, 0);
    assert.equal(normal.categoria, categoria);
    const aTiempo = calificar(t, { ...jugada, aTiempo: true });
    assert.equal(aTiempo.puntos, puntosATiempo);
    assert.equal(aTiempo.base, puntos);
  });
}

test('puntaje: falsos positivos, falsos negativos y turnos sin error', () => {
  const marcas = (t, jugada) => {
    const { sin_error, falso_positivo, falso_negativo } = calificar(t, jugada);
    return [sin_error, falso_positivo, falso_negativo];
  };
  assert.deepEqual(marcas(VALIDA, { decision: 'objetar', causal: 'ambigua' }), [false, true, false]);
  assert.deepEqual(marcas(OBJETABLE, { decision: 'no_objetar' }), [false, false, true]);
  assert.deepEqual(marcas(OBJETABLE, { decision: 'pase_tactico' }), [false, false, true]);
  assert.deepEqual(marcas(OBJETABLE, { decision: 'objetar', causal: 'compuesta' }), [false, false, false]);
  assert.deepEqual(marcas(CON_PASE, { decision: 'pase_tactico', calidad: 'debil' }), [false, false, false]);
  assert.deepEqual(marcas(CON_PASE, { decision: 'pase_tactico', calidad: 'valido' }), [true, false, false]);
});

test('puntaje: rechaza jugadas incompletas', () => {
  assert.throws(() => calificar(OBJETABLE, { decision: 'dudar' }), RangeError);
  assert.throws(() => calificar(OBJETABLE, { decision: 'objetar' }), /causal/);
  assert.throws(() => calificar(OBJETABLE, { decision: 'objetar', causal: 'especulativa_opinion' }), /calidad/);
  assert.throws(() => calificar(CON_PASE, { decision: 'pase_tactico', calidad: 'regular' }), /calidad/);
});

test('siguiente paso según la decisión', () => {
  assert.equal(siguientePaso(VALIDA, 'objetar'), 'fundamento');
  assert.equal(siguientePaso(CON_PASE, 'pase_tactico'), 'justificacion');
  assert.equal(siguientePaso(OBJETABLE, 'pase_tactico'), null);
  assert.equal(siguientePaso(VALIDA, 'no_objetar'), null);
});

test('juez: ha lugar con la causal principal o una alternativa, y el declarante no contesta', () => {
  for (const causal of ['especulativa_opinion', 'falta_fundamento']) {
    const juez = resolverJuez(OBJETABLE, { decision: 'objetar', causal });
    assert.equal(juez.resultado, 'ha_lugar');
    assert.equal(juez.respuesta, null);
  }
});

test('juez: no ha lugar si la causal es errónea, con aviso sobre el rechazo de oficio', () => {
  const juez = resolverJuez(OBJETABLE, { decision: 'objetar', causal: 'compuesta' });
  assert.equal(juez.resultado, 'no_ha_lugar');
  assert.equal(juez.respuesta, OBJETABLE.respuesta);
  assert.match(juez.aviso, /de oficio/);
});

test('juez: no ha lugar si la pregunta era válida; sin objeción no decide', () => {
  const rechazo = resolverJuez(VALIDA, { decision: 'objetar', causal: 'ambigua' });
  assert.equal(rechazo.resultado, 'no_ha_lugar');
  assert.equal(rechazo.motivacion, VALIDA.decision_juez.motivacion);
  assert.equal(rechazo.respuesta, VALIDA.respuesta);
  for (const decision of ['no_objetar', 'pase_tactico']) {
    const sinObjecion = resolverJuez(CON_PASE, { decision });
    assert.equal(sinObjecion.resultado, null);
    assert.equal(sinObjecion.respuesta, CON_PASE.respuesta);
  }
});
