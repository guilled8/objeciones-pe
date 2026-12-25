import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { crearEvaluadorLLM } from '../src/evaluador/evaluador-llm.js';
import { comprobarEvaluacion, conRespaldo } from '../src/evaluador/evaluador.js';
import { evaluadorLocal } from '../src/evaluador/evaluador-local.js';
import { cargarCasos, crearServidorEvaluador } from '../servidor/evaluador-llm.mjs';
import { crearServidorLocal } from '../servidor/local.mjs';
import { caso1, texto, turno } from './ayuda.js';

const ORIGEN = 'http://localhost:8080';
const escuchar = (servidor) => new Promise((listo) => {
  servidor.listen(0, '127.0.0.1', () => listo(`http://127.0.0.1:${servidor.address().port}`));
});

// --- Servidor local ---

/** fetch normaliza "..", así que las rutas maliciosas se envían tal cual. */
const codigoDe = (base, ruta) => new Promise((listo, fallo) => {
  const { hostname, port } = new URL(base);
  request({ hostname, port, path: ruta }, (r) => { r.resume(); listo(r.statusCode); }).on('error', fallo).end();
});

test('servidor local: entrega la aplicación y no los archivos ocultos', async (t) => {
  const servidor = crearServidorLocal();
  t.after(() => servidor.close());
  const base = await escuchar(servidor);
  const inicio = await fetch(`${base}/`);
  assert.equal(inicio.status, 200);
  assert.match(inicio.headers.get('content-type'), /text\/html/);
  assert.equal(await codigoDe(base, '/data/indice.json'), 200);
  for (const ruta of ['/.env', '/.gitignore', '/no-existe.js', '/src']) assert.equal(await codigoDe(base, ruta), 404, ruta);
  assert.equal(await codigoDe(base, '/%'), 400);
});

test('servidor local: no sale de su carpeta', async (t) => {
  const carpeta = await mkdtemp(join(tmpdir(), 'objeciones-'));
  await mkdir(join(carpeta, 'publico'));
  await writeFile(join(carpeta, 'secreto.json'), '{}');
  await writeFile(join(carpeta, 'publico', 'visible.json'), '{}');
  const servidor = crearServidorLocal(join(carpeta, 'publico'));
  t.after(() => { servidor.close(); return rm(carpeta, { recursive: true }); });
  const base = await escuchar(servidor);
  assert.equal(await codigoDe(base, '/visible.json'), 200);
  for (const ruta of ['/../secreto.json', '/%2e%2e/secreto.json', '/..%2fsecreto.json', '/x/..%2f..%2fsecreto.json', '/..%5csecreto.json', `/${encodeURIComponent(join(carpeta, 'secreto.json'))}`]) {
    assert.equal(await codigoDe(base, ruta), 404, ruta);
  }
});

// --- Evaluador con LLM: la API se simula ---

let servidor;
let base;
let enviado;
let contestar;
const respuestaDeLaApi = (datos, extra = {}) => new Response(JSON.stringify({
  stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(datos) }], ...extra,
}));
const buena = { calidad: 'valido', presentes: ['respuesta-sugerida', 'examen-directo', 'inventado'], faltantes: [], comentario: 'Bien planteado.' };

before(async () => {
  servidor = crearServidorEvaluador({
    clave: 'clave-de-prueba',
    casos: await cargarCasos(),
    pedir: async (url, opciones) => { enviado = { url, ...opciones, cuerpo: JSON.parse(opciones.body) }; return contestar(); },
  });
  base = await escuchar(servidor);
});
after(() => servidor.close());

const publicar = (cuerpo, origen = ORIGEN) => fetch(`${base}/evaluar`, {
  method: 'POST', headers: { origin: origen, 'content-type': 'application/json' }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
});
const peticion = { caso_id: caso1.id, turno_id: 't04', proposito: 'fundamento', causal: 'sugestiva', texto: 'Es directo y trae la respuesta' };

test('evaluador: envía la clave solo a la API y devuelve etiquetas conocidas', async () => {
  contestar = () => respuestaDeLaApi(buena);
  const respuesta = await publicar(peticion);
  const crudo = await respuesta.text();
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get('access-control-allow-origin'), ORIGEN);
  assert.ok(!crudo.includes('clave-de-prueba'));
  assert.deepEqual(JSON.parse(crudo), {
    calidad: 'valido',
    presentes: ['La pregunta contiene la respuesta', 'Se trata de un examen directo'],
    faltantes: [],
    comentario: 'Bien planteado.',
  });
  assert.equal(enviado.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(enviado.headers['x-api-key'], 'clave-de-prueba');
  const contenido = JSON.parse(enviado.cuerpo.messages[0].content);
  assert.equal(contenido.texto_de_la_persona, peticion.texto);
  assert.equal(contenido.pregunta, turno('t04').pregunta);
});

test('evaluador: rechaza peticiones no válidas sin llamar a la API', async () => {
  contestar = () => { throw new Error('no debía llamarse'); };
  const casosMalos = [
    [peticion, 403, 'https://otro-sitio.example'],
    ['{roto', 400],
    ['null', 400],
    [{ ...peticion, caso_id: 'nada' }, 400],
    [{ ...peticion, causal: 'compuesta' }, 400],
    [{ ...peticion, proposito: 'pase' }, 400],
    [{ ...peticion, proposito: 'otro' }, 400],
    [{ ...peticion, texto: ' ' }, 400],
    [{ ...peticion, texto: 'x'.repeat(1001) }, 400],
    [{ ...peticion, texto: 'x'.repeat(9000) }, 413],
  ];
  for (const [cuerpo, codigo, origen] of casosMalos) {
    assert.equal((await publicar(cuerpo, origen)).status, codigo, JSON.stringify(cuerpo).slice(0, 80));
  }
});

test('evaluador: una falla de la API se informa sin detalles internos', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const falla of [
    () => new Response('{}', { status: 529 }),
    () => respuestaDeLaApi(buena, { stop_reason: 'refusal' }),
    () => respuestaDeLaApi(buena, { stop_reason: 'schema_enforcement_failed', content: [] }),
    () => { throw new Error('sin red'); },
  ]) {
    contestar = falla;
    const respuesta = await publicar(peticion);
    assert.equal(respuesta.status, 502);
    assert.deepEqual(await respuesta.json(), { error: 'No se pudo evaluar en este momento.' });
  }
});

test('cliente y servidor juntos cumplen el contrato; si el servidor falla, responde el local', async (t) => {
  t.mock.method(console, 'error', () => {});
  const llm = crearEvaluadorLLM({
    url: `${base}/evaluar`,
    casoId: caso1.id,
    pedir: (url, opciones) => fetch(url, { ...opciones, headers: { ...opciones.headers, origin: ORIGEN } }),
  });
  const solicitud = { proposito: 'fundamento', turno: turno('t04'), causal: 'sugestiva', respuesta: texto(peticion.texto) };
  contestar = () => respuestaDeLaApi(buena);
  assert.equal(comprobarEvaluacion(await llm.evaluar(solicitud)).origen, 'llm');
  contestar = () => new Response('{}', { status: 500 });
  assert.equal((await conRespaldo(llm, evaluadorLocal).evaluar(solicitud)).origen, 'local');
});

test('evaluador: limita las peticiones por minuto', async () => {
  contestar = () => respuestaDeLaApi(buena);
  const codigos = [];
  for (let i = 0; i < 45; i += 1) codigos.push((await publicar(peticion)).status);
  assert.ok(codigos.includes(429));
});
