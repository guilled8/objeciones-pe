import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crearProgreso } from '../src/almacen/progreso.js';
import { crearSesion, decidir } from '../src/motor/sesion.js';
import { caso1 } from './ayuda.js';

function almacenFalso(inicial = {}) {
  const datos = new Map(Object.entries(inicial));
  return { getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => datos.set(k, v) };
}
const primerTurno = () => decidir(crearSesion(caso1), caso1, { decision: 'no_objetar' });

test('guarda la sesión en curso y la recupera al volver a abrir', () => {
  const almacen = almacenFalso();
  const estado = primerTurno();
  crearProgreso(almacen).guardarSesion(estado);
  const reabierto = crearProgreso(almacen);
  assert.deepEqual(reabierto.sesion(caso1), estado);
  assert.deepEqual(reabierto.avances(), { [caso1.id]: 1 });
  assert.equal(reabierto.registros().length, 1);
});

test('archivar mueve los turnos al historial sin duplicarlos', () => {
  const progreso = crearProgreso(almacenFalso());
  const estado = primerTurno();
  progreso.guardarSesion(estado);
  progreso.archivar(estado, new Date('2026-01-02T03:04:05Z'));
  assert.equal(progreso.sesion(caso1), null);
  assert.equal(progreso.registros().length, 1);
  assert.equal(progreso.historial[0].fecha, '2026-01-02T03:04:05.000Z');
  assert.equal(progreso.historial[0].completa, false);
});

test('una sesión sin turnos jugados no ensucia el historial', () => {
  const progreso = crearProgreso(almacenFalso());
  progreso.archivar(crearSesion(caso1));
  assert.equal(progreso.historial.length, 0);
});

test('descarta una sesión que ya no corresponde al contenido del caso', () => {
  const progreso = crearProgreso(almacenFalso());
  progreso.guardarSesion(primerTurno());
  const cambiado = structuredClone(caso1);
  cambiado.turnos[0].id = 'otro';
  assert.equal(progreso.sesion(cambiado), null);
});

test('con datos dañados o sin almacenamiento empieza de cero y sigue funcionando', () => {
  for (const almacen of [almacenFalso({ 'objeciones-pe': '{roto' }), almacenFalso({ 'objeciones-pe': '{"version":9}' }), null]) {
    const progreso = crearProgreso(almacen);
    progreso.guardarSesion(primerTurno());
    assert.equal(progreso.registros().length, 1);
    assert.equal(progreso.persistente, almacen !== null);
  }
});

test('avisa si el almacenamiento está lleno', () => {
  const progreso = crearProgreso({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); } });
  progreso.guardarSesion(primerTurno());
  assert.equal(progreso.persistente, false);
  assert.equal(progreso.registros().length, 1);
});

test('borrar resultados conserva las preferencias', () => {
  const progreso = crearProgreso(almacenFalso());
  progreso.guardarPreferencias({ temporizador: true });
  progreso.guardarSesion(primerTurno());
  progreso.borrarResultados();
  assert.equal(progreso.registros().length, 0);
  assert.equal(progreso.preferencias.temporizador, true);
});
