import { resumir } from '../motor/estadisticas.js';
import { h } from './dom.js';
import { CATEGORIA, conSigno, plural, porcentaje } from './textos.js';

/** Panel de resultados acumulados. */
export function vistaPanel({ progreso, indice, catalogo, alBorrar }) {
  const registros = progreso.registros();
  if (registros.length === 0) {
    return h('div', { class: 'pagina' },
      h('h1', {}, 'Resultados'),
      h('p', { class: 'entrada' }, 'Aún no has respondido ninguna pregunta.'),
      h('div', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#inicio' }, 'Elegir un caso')));
  }
  const r = resumir(registros);
  const titulos = new Map(indice.casos.map((c) => [c.id, c.titulo]));
  const nombres = new Map(catalogo.causales.map((c) => [c.codigo, c.nombre]));
  return h('div', { class: 'pagina' },
    h('h1', {}, 'Resultados'),
    h('p', { class: 'puntaje' }, h('span', {}, 'Puntaje total'), h('strong', {}, String(r.puntaje).replace('-', '−')),
      h('span', {}, `en ${plural(r.turnos, 'pregunta')}`)),
    h('dl', { class: 'cifras' },
      cifra('Precisión', porcentaje(r.precision), 'Turnos sin ningún error'),
      cifra('Decisión acertada', porcentaje(r.precision_decision), 'Distinguiste la válida de la objetable'),
      cifra('Falsos positivos', r.falsos_positivos, 'Objetaste una pregunta válida'),
      cifra('Falsos negativos', r.falsos_negativos, 'Dejaste pasar una objetable'),
      cifra('Racha actual', r.racha_actual, `La mejor: ${r.racha_mejor}`),
      cifra('Tiempos agotados', r.tiempos_agotados, 'Con el temporizador activo')),
    seccionCausales(r.por_causal, nombres),
    seccionHistorial(progreso.historial, titulos),
    seccionRevision(registros.filter((x) => x.revision), titulos),
    h('section', {},
      h('h2', {}, 'Tus datos'),
      h('p', {}, 'Los resultados se guardan solo en este navegador.'),
      h('button', { type: 'button', class: 'boton', onclick: () => {
        if (globalThis.confirm('Se borrarán todos tus resultados y casos en curso. No se puede deshacer.')) alBorrar();
      } }, 'Borrar mis resultados')));
}

function cifra(nombre, valor, detalle) {
  return h('div', {}, h('dt', {}, nombre), h('dd', {}, String(valor)), h('dd', { class: 'detalle' }, detalle));
}

function seccionCausales(porCausal, nombres) {
  const filas = Object.entries(porCausal).sort(([, a], [, b]) => b.turnos - a.turnos);
  return h('section', {},
    h('h2', {}, 'Por causal'),
    h('p', { class: 'nota' }, 'Turnos resueltos sin error, según la causal que correspondía.'),
    h('ul', { class: 'medidores' }, filas.map(([codigo, g]) => h('li', {},
      h('div', { class: 'medidor-titulo' },
        h('span', {}, nombres.get(codigo) ?? codigo),
        h('strong', {}, g.turnos > 0 ? `${g.sin_error} de ${g.turnos}` : 'sin turnos')),
      g.turnos > 0 && h('progress', { max: g.turnos, value: g.sin_error, 'aria-label': `${nombres.get(codigo) ?? codigo}: ${g.sin_error} de ${g.turnos}` }),
      detalleCausal(g, nombres)))));
}

function detalleCausal(g, nombres) {
  const partes = [];
  if (g.omitidos > 0) partes.push(`Sin objetar: ${g.omitidos}`);
  const debiles = g.causal_correcta - g.completos;
  if (debiles > 0) partes.push(`Fundamento débil: ${debiles}`);
  if (g.pases > 0) partes.push(`Pases tácticos: ${g.pases}`);
  const confusiones = Object.entries(g.confundida_con).map(([codigo, veces]) => `${(nombres.get(codigo) ?? codigo).toLowerCase()} (${veces})`);
  if (confusiones.length > 0) partes.push(`Confundida con: ${confusiones.join(', ')}`);
  if (g.objeciones_indebidas > 0) partes.push(`Invocada en preguntas válidas: ${g.objeciones_indebidas}`);
  return partes.length > 0 && h('p', { class: 'nota' }, partes.join(' · '));
}

function seccionHistorial(historial, titulos) {
  if (historial.length === 0) return null;
  const formato = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' });
  return h('section', {},
    h('h2', {}, 'Historial'),
    h('div', { class: 'tabla' }, h('table', {},
      h('thead', {}, h('tr', {}, ['Fecha', 'Caso', 'Preguntas', 'Precisión', 'Puntaje'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, [...historial].reverse().map((entrada) => {
        const r = resumir(entrada.registros);
        return h('tr', {},
          h('td', {}, formato.format(new Date(entrada.fecha))),
          h('td', {}, titulos.get(entrada.caso_id) ?? entrada.caso_id),
          h('td', {}, entrada.completa ? r.turnos : `${r.turnos} (incompleto)`),
          h('td', {}, porcentaje(r.precision)),
          h('td', {}, conSigno(r.puntaje)));
      })))));
}

function seccionRevision(marcados, titulos) {
  if (marcados.length === 0) return null;
  return h('section', {},
    h('h2', {}, 'Calificaciones por revisar'),
    h('ul', { class: 'marcados' }, marcados.map((m) => h('li', {},
      h('strong', {}, `${titulos.get(m.caso_id) ?? m.caso_id}, pregunta ${Number(m.turno_id.slice(1))}`),
      ` · ${CATEGORIA[m.categoria].titulo} · ${conSigno(m.puntos)}`,
      m.revision.motivo && h('p', {}, m.revision.motivo)))),
    h('button', { type: 'button', class: 'boton', onclick: () => descargar('calificaciones-por-revisar.json', marcados) }, 'Exportar en JSON'));
}

function descargar(nombre, datos) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
