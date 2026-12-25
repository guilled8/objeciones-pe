import { h } from './dom.js';
import { CONTRAPARTE, PARTE, PARTE_ARTICULO, descripcionDeclarante } from './textos.js';

const lista = (textos) => h('ul', {}, textos.map((texto) => h('li', {}, texto)));

/** Pantalla previa a la audiencia: caso, rol y opciones de inicio. */
export function vistaFicha({ caso, sesion, preferencias, alEmpezar, alContinuar }) {
  const temporizador = h('input', { type: 'checkbox', id: 'temporizador', checked: preferencias.temporizador });
  return h('div', { class: 'pagina' },
    h('p', { class: 'migas' }, h('a', { href: '#inicio' }, 'Casos')),
    h('h1', {}, caso.titulo),
    h('p', { class: 'entrada' }, caso.calificacion),
    h('section', { class: 'arranque', 'aria-label': 'Empezar' },
      h('p', { class: 'rol' }, 'Representas a ', h('strong', {}, PARTE_ARTICULO[caso.rol_usuario]),
        `. Las preguntas las hace ${PARTE_ARTICULO[CONTRAPARTE[caso.rol_usuario]]}.`),
      sesion && h('div', { class: 'acciones' },
        h('button', { type: 'button', class: 'boton principal', onclick: alContinuar },
          `Continuar en la pregunta ${sesion.indice + 1} de ${caso.turnos.length}`)),
      h('label', { class: 'casilla', for: 'temporizador' }, temporizador,
        h('span', {}, h('strong', {}, 'Decidir en 8 segundos. '), 'Solo limita la decisión: el fundamento se escribe sin tiempo.')),
      h('div', { class: 'acciones' },
        h('button', {
          type: 'button',
          class: sesion ? 'boton' : 'boton principal',
          onclick: () => alEmpezar({ temporizador: temporizador.checked }),
        }, sesion ? 'Empezar de nuevo' : 'Comenzar la audiencia')),
      sesion && h('p', { class: 'nota' }, 'Si empiezas de nuevo, los turnos ya jugados se conservan en tus resultados.')),
    contenidoExpediente(caso, { abierto: true }),
  );
}

/** Hechos, teorías y declaraciones previas. */
export function contenidoExpediente(caso, { abierto = false } = {}) {
  const propia = caso.rol_usuario;
  const ajena = CONTRAPARTE[propia];
  const declarantes = new Map(caso.declarantes.map((d) => [d.id, d]));
  const seccion = (titulo, desplegada, ...contenido) => h('details', { open: desplegada }, h('summary', {}, titulo), ...contenido);
  const teoria = ({ relato, proposiciones, debilidades }) => [
    h('p', {}, relato),
    h('h4', {}, 'Lo que busca probar'), lista(proposiciones),
    h('h4', {}, 'Puntos débiles'), lista(debilidades),
  ];
  return h('div', { class: 'expediente-contenido' },
    seccion('Hechos', true,
      caso.hechos.map((parrafo) => h('p', {}, parrafo)),
      h('h4', {}, 'En discusión'), lista(caso.puntos_controvertidos)),
    seccion(`Tu teoría del caso (${PARTE[propia]})`, true, teoria(caso.teorias[propia])),
    seccion(`Teoría contraria (${PARTE[ajena]})`, abierto, teoria(caso.teorias[ajena])),
    seccion('Declaraciones previas', true,
      caso.declaraciones_previas.map((previa) => {
        const declarante = declarantes.get(previa.declarante);
        return h('article', { class: 'previa' },
          h('h4', {}, declarante.nombre),
          h('p', { class: 'previa-datos' }, `${descripcionDeclarante(declarante)} · ${previa.documento}, ${fecha(previa.fecha)}`),
          previa.fragmentos.map((f) => h('blockquote', {}, `«${f.texto}»`)));
      })),
  );
}

/** Fragmentos relacionados con un turno, para la corrección. */
export function fragmentosDelTurno(caso, turno) {
  return caso.declaraciones_previas.flatMap((previa) => previa.fragmentos
    .filter((f) => turno.referencias.includes(f.id))
    .map((f) => ({ ...f, documento: previa.documento, nombre: caso.declarantes.find((d) => d.id === previa.declarante).nombre })));
}

function fecha(iso) {
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));
}
