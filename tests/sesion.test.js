import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluadorLocal } from '../src/evaluador/evaluador-local.js';
import { resumir } from '../src/motor/estadisticas.js';
import {
  avanzar, crearSesion, decidir, fundamentar, justificar, marcarRevision, quitarRevision,
  reescribir, registroActual, retroalimentacion, turnoActual,
} from '../src/motor/sesion.js';
import { caso1, opcion, texto, turno } from './ayuda.js';

const en = (id, opciones) => ({ ...crearSesion(caso1, opciones), indice: caso1.turnos.findIndex((t) => t.id === id) });

/** Juega el turno actual y pasa al siguiente, reescribiendo si hace falta. */
async function jugar(estado, { decision, causal, respuesta, segundos }) {
  let e = decidir(estado, caso1, { decision, segundos });
  if (e.fase === 'fundamento') e = await fundamentar(e, caso1, { causal, respuesta }, evaluadorLocal);
  if (e.fase === 'justificacion') e = await justificar(e, caso1, { respuesta }, evaluadorLocal);
  if (registroActual(e).requiere_reescritura) e = await reescribir(e, caso1, 'Fundamento reescrito', evaluadorLocal);
  return avanzar(e, caso1);
}

test('sesión perfecta sin temporizador: 6 objeciones y 4 abstenciones suman 130', async () => {
  let estado = crearSesion(caso1);
  while (estado.fase !== 'fin') {
    const t = turnoActual(estado, caso1);
    estado = await jugar(estado, t.es_objetable
      ? { decision: 'objetar', causal: t.causal_principal, respuesta: texto(t.fundamento_modelo) }
      : { decision: 'no_objetar' });
  }
  const resumen = resumir(estado.registros);
  assert.equal(resumen.puntaje, 6 * 15 + 4 * 10);
  assert.equal(resumen.precision, 1);
  assert.equal(resumen.racha_mejor, 10);
  assert.equal(turnoActual(estado, caso1), null);
});

test('sesión perfecta con temporizador: el bonus solo se suma en las 6 objeciones', async () => {
  let estado = crearSesion(caso1, { temporizador: true });
  while (estado.fase !== 'fin') {
    const t = turnoActual(estado, caso1);
    estado = await jugar(estado, t.es_objetable
      ? { decision: 'objetar', causal: t.causal_principal, respuesta: opcion('a'), segundos: 7.9 }
      : { decision: 'no_objetar', segundos: 2 });
  }
  assert.equal(resumir(estado.registros).puntaje, 6 * 18 + 4 * 10);
});

test('temporizador: a los 8 segundos se registra "no objeta" aunque llegue otra decisión', () => {
  const objetable = decidir(en('t05', { temporizador: true }), caso1, { decision: 'objetar', segundos: 8 });
  assert.equal(objetable.fase, 'resultado');
  assert.equal(registroActual(objetable).decision, 'no_objetar');
  assert.equal(registroActual(objetable).puntos, -10);
  assert.equal(registroActual(objetable).agotado, true);

  const valida = decidir(en('t03', { temporizador: true }), caso1, { decision: null, segundos: 8.2 });
  assert.equal(registroActual(valida).puntos, 10);

  assert.throws(() => decidir(en('t05', { temporizador: true }), caso1, { decision: 'objetar' }), /segundos/);
});

test('sin temporizador, los segundos se ignoran y no hay bonus', async () => {
  let estado = decidir(en('t05'), caso1, { decision: 'objetar', segundos: 60 });
  estado = await fundamentar(estado, caso1, { causal: 'especulativa_opinion', respuesta: opcion('a') }, evaluadorLocal);
  assert.equal(registroActual(estado).puntos, 15);
});

test('tras un error exige reescribir antes de avanzar, y la reescritura no da puntos', async () => {
  let estado = decidir(en('t05'), caso1, { decision: 'no_objetar' });
  assert.throws(() => avanzar(estado, caso1), /Reescribe/);
  await assert.rejects(reescribir(estado, caso1, '   ', evaluadorLocal), /Escribe/);

  estado = await reescribir(estado, caso1, 'No me gusta', evaluadorLocal);
  assert.notEqual(registroActual(estado).reescritura.evaluacion.calidad, 'valido');
  estado = await reescribir(estado, caso1, turno('t05').fundamento_modelo, evaluadorLocal);
  assert.equal(registroActual(estado).reescritura.evaluacion.calidad, 'valido');
  assert.equal(registroActual(estado).puntos, -10);
  assert.equal(avanzar(estado, caso1).fase, 'decision');
});

test('un turno sin error avanza directamente y no admite reescritura', async () => {
  const estado = decidir(en('t03'), caso1, { decision: 'no_objetar' });
  await assert.rejects(reescribir(estado, caso1, 'Texto cualquiera', evaluadorLocal), /no requiere/);
  assert.equal(avanzar(estado, caso1).indice, 3);
});

test('objetar una pregunta válida: no se evalúa el fundamento y se reescribe por qué procedía', async () => {
  let estado = decidir(en('t07'), caso1, { decision: 'objetar' });
  estado = await fundamentar(estado, caso1, { causal: 'sugestiva', respuesta: texto('En el contrainterrogatorio no es pertinente') }, evaluadorLocal);
  const registro = registroActual(estado);
  assert.equal(registro.puntos, -8);
  assert.equal(registro.evaluacion, null);
  assert.equal(registro.juez.resultado, 'no_ha_lugar');
  assert.equal(retroalimentacion(turno('t07'), registro).modelo, turno('t07').fundamento_modelo);
  estado = await reescribir(estado, caso1, turno('t07').fundamento_modelo, evaluadorLocal);
  assert.equal(registroActual(estado).reescritura.evaluacion.calidad, 'valido');
});

test('la corrección sigue la causal alternativa que eligió el usuario', async () => {
  let estado = decidir(en('t05'), caso1, { decision: 'objetar' });
  estado = await fundamentar(estado, caso1, { causal: 'falta_fundamento', respuesta: opcion('c') }, evaluadorLocal);
  const registro = registroActual(estado);
  assert.equal(registro.puntos, 8);
  const { modelo } = retroalimentacion(turno('t05'), registro);
  assert.match(modelo, /jardín/);
  estado = await reescribir(estado, caso1, modelo, evaluadorLocal);
  assert.equal(registroActual(estado).reescritura.evaluacion.calidad, 'valido');
});

test('con causal errónea, la corrección usa la causal principal', async () => {
  let estado = decidir(en('t08'), caso1, { decision: 'objetar' });
  estado = await fundamentar(estado, caso1, { causal: 'sugestiva', respuesta: opcion('c') }, evaluadorLocal);
  const correccion = retroalimentacion(turno('t08'), registroActual(estado));
  assert.equal(registroActual(estado).puntos, 3);
  assert.equal(correccion.causal_correcta, 'compuesta');
  assert.equal(correccion.decision_esperada.resultado, 'ha_lugar');
  assert.ok(correccion.explicacion.length > 0);
});

test('pase táctico admitido: pide justificación; si es débil, se corrige el pase', async () => {
  const inicio = decidir(en('t02'), caso1, { decision: 'pase_tactico' });
  assert.equal(inicio.fase, 'justificacion');
  const valido = await justificar(inicio, caso1, { respuesta: opcion('a') }, evaluadorLocal);
  assert.equal(registroActual(valido).puntos, 10);
  assert.equal(registroActual(valido).juez.resultado, null);
  const debil = await justificar(inicio, caso1, { respuesta: opcion('b') }, evaluadorLocal);
  assert.equal(registroActual(debil).puntos, 3);
  const correccion = retroalimentacion(turno('t02'), registroActual(debil));
  assert.equal(correccion.proposito, 'pase');
  assert.equal(correccion.modelo, turno('t02').pase_tactico.justificacion_modelo);
});

test('pase táctico no admitido o en pregunta válida: se resuelve sin justificación', () => {
  const objetable = registroActual(decidir(en('t05'), caso1, { decision: 'pase_tactico' }));
  assert.equal(objetable.puntos, -10);
  assert.equal(retroalimentacion(turno('t05'), objetable).proposito, 'fundamento');
  assert.equal(registroActual(decidir(en('t03'), caso1, { decision: 'pase_tactico' })).puntos, 10);
});

test('marcar para revisión no cambia el puntaje y se puede quitar', async () => {
  let estado = decidir(en('t05'), caso1, { decision: 'objetar' });
  estado = await fundamentar(estado, caso1, { causal: 'especulativa_opinion', respuesta: texto('El policía no lee mentes') }, evaluadorLocal);
  const antes = registroActual(estado).puntos;
  const marcado = marcarRevision(estado, 't05', ' Mi argumento es correcto ');
  assert.deepEqual(registroActual(marcado).revision, { motivo: 'Mi argumento es correcto' });
  assert.equal(registroActual(marcado).puntos, antes);
  assert.equal(resumir(marcado.registros).en_revision, 1);
  assert.equal(registroActual(quitarRevision(marcado, 't05')).revision, null);
  assert.throws(() => marcarRevision(estado, 't09'), RangeError);
});

test('las acciones fuera de fase, sin respuesta o de otro caso se rechazan', async () => {
  const inicio = crearSesion(caso1);
  assert.throws(() => avanzar(inicio, caso1), /no permitida/);
  await assert.rejects(fundamentar(inicio, caso1, { causal: 'sugestiva', respuesta: texto('x') }, evaluadorLocal), /no permitida/);
  assert.throws(() => decidir(inicio, { ...caso1, id: 'otro-caso' }, { decision: 'no_objetar' }), /otro-caso/);
  const objetando = decidir(inicio, caso1, { decision: 'objetar' });
  await assert.rejects(fundamentar(objetando, caso1, { causal: '', respuesta: texto('x') }, evaluadorLocal), /causal/);
  await assert.rejects(fundamentar(objetando, caso1, { causal: 'sugestiva', respuesta: texto(' ') }, evaluadorLocal), /Escribe/);
});

test('el estado no se modifica y sobrevive a guardarse como JSON', async () => {
  const inicio = crearSesion(caso1, { temporizador: true });
  const copia = structuredClone(inicio);
  const objetando = decidir(inicio, caso1, { decision: 'objetar', segundos: 3 });
  assert.deepEqual(inicio, copia);
  const restaurado = JSON.parse(JSON.stringify(objetando));
  const fin = await fundamentar(restaurado, caso1, { causal: 'tergiversacion', respuesta: opcion('a') }, evaluadorLocal);
  assert.equal(registroActual(fin).puntos, 18);
  assert.deepEqual(JSON.parse(JSON.stringify(fin)), fin);
});

test('estadísticas de una sesión con errores', async () => {
  let estado = crearSesion(caso1);
  const jugadas = [
    { decision: 'objetar', causal: 'capciosa', respuesta: opcion('a') }, //          t01 +15
    { decision: 'pase_tactico', respuesta: opcion('a') }, //                         t02 +10
    { decision: 'no_objetar' }, //                                                   t03 +10
    { decision: 'objetar', causal: 'capciosa', respuesta: opcion('a') }, //          t04  +3
    { decision: 'no_objetar' }, //                                                   t05 -10
    { decision: 'no_objetar' }, //                                                   t06 +10
    { decision: 'objetar', causal: 'sugestiva', respuesta: opcion('a') }, //         t07  -8
    { decision: 'objetar', causal: 'compuesta', respuesta: opcion('b') }, //         t08  +8
    { decision: 'pase_tactico' }, //                                                 t09 +10
    { decision: 'objetar', causal: 'conclusiva', respuesta: opcion('a') }, //        t10 +15
  ];
  for (const jugada of jugadas) estado = await jugar(estado, jugada);
  const r = resumir(estado.registros);
  assert.equal(r.puntaje, 63);
  assert.equal(r.precision, 0.6);
  assert.equal(r.precision_decision, 0.8);
  assert.equal(r.falsos_positivos, 1);
  assert.equal(r.falsos_negativos, 1);
  assert.equal(r.racha_mejor, 3);
  assert.equal(r.racha_actual, 2);
  assert.equal(r.por_causal.tergiversacion.completos, 1);
  assert.equal(r.por_causal.repetitiva.pases, 1);
  assert.equal(r.por_causal.repetitiva.sin_error, 1);
  assert.equal(r.por_causal.compuesta.sin_error, 0);
  assert.deepEqual(r.por_causal.sugestiva.confundida_con, { capciosa: 1 });
  assert.equal(r.por_causal.sugestiva.objeciones_indebidas, 1);
  assert.equal(r.por_causal.especulativa_opinion.omitidos, 1);
  assert.equal(r.por_causal.compuesta.causal_correcta, 1);
  assert.equal(r.por_causal.compuesta.completos, 0);
});

test('estadísticas sin turnos', () => {
  const r = resumir([]);
  assert.equal(r.puntaje, 0);
  assert.equal(r.precision, null);
  assert.deepEqual(r.por_causal, {});
});
