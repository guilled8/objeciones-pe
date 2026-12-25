import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comprobarEvaluacion, conRespaldo } from '../src/evaluador/evaluador.js';
import { evaluadorLocal, evaluarLocal } from '../src/evaluador/evaluador-local.js';
import { contieneVariante, palabras } from '../src/evaluador/normalizar.js';
import { opcion, texto, turno } from './ayuda.js';

const contiene = (frase, variante) => contieneVariante(palabras(frase), variante);
const calidad = (id, causal, frase, proposito = 'fundamento') => evaluarLocal({
  proposito, turno: turno(id), causal, respuesta: texto(frase),
}).calidad;

test('normaliza mayúsculas, tildes, eñes y horas', () => {
  assert.deepEqual(palabras('¡Objeción! La SEÑORA salió a las 21:50'), ['|', 'objecion', '|', 'la', 'señora', 'salio', 'a', 'las', '21', '50']);
  assert.ok(contiene('conforme al art. 378.4', '378'));
});

test('las palabras largas coinciden por el inicio y las cortas enteras', () => {
  assert.ok(contiene('Le atribuye algo falso', 'atribuy'));
  assert.ok(contiene('Es lo que ella vio', 'vio'));
  assert.ok(!contiene('Fue un acto violento', 'vio'));
});

test('una variante no cruza signos de puntuación', () => {
  assert.ok(!contiene('El examen, directo o no', 'examen directo'));
});

test('una coincidencia negada no cuenta', () => {
  assert.ok(!contiene('La pregunta no contiene la respuesta', 'contiene la respuesta'));
  assert.ok(!contiene('Esto no es examen directo', 'examen directo'));
  assert.ok(contiene('No solo contiene la respuesta, además confunde', 'contiene la respuesta'));
  assert.ok(contiene('Al testigo no le consta', 'no le consta'));
});

// Frases escritas como las diría un usuario, distintas del modelo.
const frases = [
  ['t01', 'tergiversacion', 'En la declaración previa él habló de una casaca azul, el fiscal le está atribuyendo otra cosa', 'valido'],
  ['t01', 'tergiversacion', 'El fiscal está tergiversando lo que se dijo', 'debil'],
  ['t01', 'sugestiva', 'Contiene la respuesta y el artículo 376 lo prohíbe', 'valido'],
  ['t01', 'sugestiva', 'En la declaración dijo azul, le atribuye algo falso', 'invalido'],
  ['t02', 'repetitiva', 'Señor juez, eso ya lo contestó dos veces y no hay nada que aclarar', 'valido'],
  ['t02', 'repetitiva', 'El acusado ya contestó eso y no hay nada que aclarar', 'valido'],
  ['t02', 'repetitiva', 'Ya respondió, pero hace falta aclarar la hora', 'debil'],
  ['t04', 'sugestiva', 'Es examen directo y la pregunta sugiere la respuesta', 'valido'],
  ['t04', 'sugestiva', 'Es examen directo y la pregunta no sugiere la respuesta', 'debil'],
  ['t05', 'especulativa_opinion', 'El testigo no puede saber la intención de otra persona, está especulando', 'valido'],
  ['t05', 'falta_fundamento', 'Asume que tenía el celular, pero lo hallaron en el jardín', 'valido'],
  ['t08', 'compuesta', 'Son varias preguntas juntas y no se sabrá a cuál contesta', 'valido'],
  ['t10', 'conclusiva', 'El perito analizó una huella; la autoría la decide el juez', 'valido'],
  ['t10', 'conclusiva', 'Esa pregunta me parece mal hecha', 'invalido'],
];
for (const [id, causal, frase, esperada] of frases) {
  test(`evaluador: ${id} ${causal} → ${esperada}: "${frase}"`, () => {
    assert.equal(calidad(id, causal, frase), esperada);
  });
}

test('evaluador: informa los conceptos presentes y los que faltan', () => {
  const resultado = evaluarLocal({
    proposito: 'fundamento', turno: turno('t04'), causal: 'sugestiva', respuesta: texto('La pregunta contiene la respuesta sobre la identidad'),
  });
  assert.equal(resultado.calidad, 'debil');
  assert.deepEqual(resultado.faltantes, ['Se trata de un examen directo']);
  assert.ok(resultado.presentes.includes('La pregunta contiene la respuesta'));
});

test('evaluador: una lista de palabras sueltas muy breve no basta', () => {
  assert.equal(calidad('t01', 'tergiversacion', 'azul tergiversa'), 'debil');
});

test('evaluador: justificación del pase táctico', () => {
  assert.equal(calidad('t02', null, 'Dirá lo mismo y eso refuerza la coartada', 'pase'), 'valido');
  assert.equal(calidad('t02', null, 'No quiero molestar al juez ahora', 'pase'), 'invalido');
  assert.equal(calidad('t10', null, 'El informe no es concluyente y su respuesta favorece a la defensa', 'pase'), 'valido');
});

test('evaluador: opciones', () => {
  const evaluar = (id, causal, elegida) => evaluarLocal({
    proposito: 'fundamento', turno: turno(id), causal, respuesta: opcion(elegida),
  });
  assert.equal(evaluar('t05', 'especulativa_opinion', 'a').calidad, 'valido');
  assert.equal(evaluar('t05', 'especulativa_opinion', 'c').calidad, 'debil');
  assert.equal(evaluar('t05', 'especulativa_opinion', 'd').calidad, 'invalido');
  const otra = evaluar('t05', 'especulativa_opinion', 'b');
  assert.equal(otra.calidad, 'debil');
  assert.match(otra.comentario, /otra causal/);
  assert.throws(() => evaluar('t05', 'especulativa_opinion', 'z'), RangeError);
});

test('contrato: rechaza evaluaciones mal formadas', async () => {
  const solicitud = { proposito: 'fundamento', turno: turno('t04'), causal: 'sugestiva', respuesta: texto('Es examen directo') };
  const buena = await evaluadorLocal.evaluar(solicitud);
  assert.equal(comprobarEvaluacion(buena), buena);
  for (const mala of [null, {}, { ...buena, calidad: 'excelente' }, { ...buena, faltantes: 'nada' }, { ...buena, comentario: 5 }]) {
    assert.throws(() => comprobarEvaluacion(mala), TypeError);
  }
});

test('respaldo: usa el evaluador principal y cae al local si falla o responde mal', async () => {
  const solicitud = { proposito: 'fundamento', turno: turno('t04'), causal: 'sugestiva', respuesta: texto('Es examen directo y sugiere la respuesta') };
  const delLlm = { calidad: 'debil', presentes: [], faltantes: [], comentario: null, origen: 'llm' };
  const fallos = [];
  const con = (evaluar) => conRespaldo({ evaluar }, evaluadorLocal, (e) => fallos.push(e.message));

  assert.equal((await con(async () => delLlm).evaluar(solicitud)).origen, 'llm');
  assert.equal((await con(async () => { throw new Error('sin red'); }).evaluar(solicitud)).origen, 'local');
  assert.equal((await con(async () => ({ calidad: 'bien' })).evaluar(solicitud)).origen, 'local');
  assert.equal(fallos.length, 2);

  let llamadas = 0;
  const conOpcion = con(async () => { llamadas += 1; return delLlm; });
  assert.equal((await conOpcion.evaluar({ ...solicitud, respuesta: opcion('a') })).origen, 'opcion');
  assert.equal(llamadas, 0);
});
