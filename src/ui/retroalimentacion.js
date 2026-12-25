import { retroalimentacion } from '../motor/sesion.js';
import { h } from './dom.js';
import { fragmentosDelTurno } from './expediente.js';
import { BASE, CATEGORIA, RELACION, conSigno } from './textos.js';

const ORIGEN = {
  local: 'Evaluación automática por conceptos clave.',
  llm: 'Evaluación con inteligencia artificial.',
};

/** Decisión del juez, puntaje, corrección y reescritura de un turno. */
export function vistaResultado({
  caso, turno, registro, nombreCausal, textoSiguiente, alReescribir, alRevisar, alAvanzar,
}) {
  const correccion = retroalimentacion(turno, registro);
  const { titulo, tono } = CATEGORIA[registro.categoria];
  const pendiente = registro.requiere_reescritura && !registro.reescritura;
  return h('div', { class: `resultado ${tono}` },
    h('div', { class: 'veredicto' },
      h('h2', {}, registro.agotado && registro.categoria === 'omision' ? 'Se acabó el tiempo: la pregunta era objetable' : titulo),
      h('p', { class: 'puntos' }, `${conSigno(registro.puntos)} puntos`,
        registro.bonus > 0 && h('span', {}, ` (incluye ${conSigno(registro.bonus)} por decidir a tiempo)`))),
    registro.agotado && !registro.es_objetable && h('p', {}, 'Se acabó el tiempo y se registró que no objetaste.'),
    enAudiencia(registro),
    tuRespuesta(turno, registro, nombreCausal),
    h('section', {},
      h('h3', {}, registro.sin_error ? 'Por qué' : 'La respuesta correcta'),
      !registro.sin_error && respuestaCorrecta(turno, registro, correccion, nombreCausal),
      h('p', {}, correccion.explicacion),
      correccion.riesgo_pase && h('p', {}, h('strong', {}, 'Riesgo de dejarla pasar: '), correccion.riesgo_pase)),
    baseLegal(correccion.base),
    fragmentos(caso, turno),
    registro.requiere_reescritura && reescritura(registro, correccion, alReescribir),
    revision(registro, alRevisar),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'boton principal', disabled: pendiente, onclick: alAvanzar }, textoSiguiente)),
    pendiente && h('p', { class: 'nota' }, 'Reescribe el fundamento para continuar.'),
  );
}

function enAudiencia({ juez }) {
  return h('section', { class: 'en-audiencia', 'aria-label': 'En la audiencia' },
    juez.resultado && h('p', { class: 'juez' }, h('span', { class: 'quien' }, 'Juez'), juez.motivacion),
    juez.respuesta && h('p', {}, h('span', { class: 'quien' }, 'Respuesta del declarante'), juez.respuesta),
    juez.aviso && h('p', { class: 'nota' }, juez.aviso));
}

function tuRespuesta(turno, registro, nombreCausal) {
  const { respuesta, evaluacion, causal } = registro;
  if (!respuesta) return null;
  const opciones = registro.decision === 'pase_tactico' ? turno.pase_tactico.opciones : turno.opciones_fundamento;
  const texto = respuesta.tipo === 'opcion' ? opciones.find((o) => o.id === respuesta.id).texto : respuesta.texto;
  return h('section', {},
    h('h3', {}, 'Lo que dijiste'),
    causal && h('p', {}, h('strong', {}, nombreCausal(causal))),
    h('blockquote', {}, texto),
    evaluacion && detalleEvaluacion(evaluacion));
}

function detalleEvaluacion({ presentes, faltantes, comentario, origen }) {
  return h('div', { class: 'evaluacion' },
    comentario && h('p', {}, comentario),
    (presentes.length > 0 || faltantes.length > 0) && h('ul', { class: 'conceptos' },
      presentes.map((c) => h('li', { class: 'presente' }, h('span', { class: 'oculto' }, 'Incluido: '), c)),
      faltantes.map((c) => h('li', { class: 'falta' }, h('strong', {}, 'Falta: '), c))),
    ORIGEN[origen] && h('p', { class: 'nota' }, ORIGEN[origen]));
}

function respuestaCorrecta(turno, registro, correccion, nombreCausal) {
  const { decision_esperada: juez } = correccion;
  const yaResuelto = registro.juez.resultado === juez.resultado;
  return [
    turno.es_objetable
      ? h('p', {}, 'Causal: ', h('strong', {}, nombreCausal(correccion.causal_correcta)), '.')
      : h('p', {}, h('strong', {}, 'No objetar.')),
    correccion.causales_alternativas.length > 0 && h('div', {},
      h('p', {}, 'También se acepta:'),
      h('ul', {}, correccion.causales_alternativas.map((a) => h('li', {}, h('strong', {}, `${nombreCausal(a.causal)}. `), a.motivo)))),
    h('blockquote', { class: 'modelo' }, correccion.modelo),
    !yaResuelto && correccion.proposito === 'fundamento'
      && h('p', {}, h('strong', {}, 'El juez habría resuelto: '), juez.motivacion),
  ];
}

function baseLegal({ tipo, normas, nota, verificar }) {
  return h('section', {},
    h('h3', {}, 'Base'),
    h('p', {}, h('strong', {}, `${BASE[tipo]}. `), nota),
    normas.length > 0 && h('ul', { class: 'normas' }, normas.map((n) => h('li', {},
      h('strong', {}, mayuscula(n.cita)), ` (${RELACION[n.relacion]}): ${n.contenido}`))),
    verificar.map((punto) => h('p', { class: 'verificar' }, h('strong', {}, '[VERIFICAR] '), punto.replace('[VERIFICAR] ', ''))));
}

function fragmentos(caso, turno) {
  const lista = fragmentosDelTurno(caso, turno);
  return lista.length > 0 && h('section', {},
    h('h3', {}, 'Lo que consta en el expediente'),
    lista.map((f) => h('figure', { class: 'cita' },
      h('blockquote', {}, `«${f.texto}»`), h('figcaption', {}, `${f.nombre}. ${f.documento}`))));
}

function reescritura(registro, correccion, alReescribir) {
  const area = h('textarea', { id: 'reescritura', rows: 4, maxlength: 1000, value: registro.reescritura?.texto ?? '' });
  const aviso = h('p', { class: 'aviso', role: 'alert' });
  const boton = h('button', { type: 'submit', class: 'boton' }, registro.reescritura ? 'Volver a evaluar' : 'Evaluar mi nueva versión');
  const pedido = {
    pase: 'Escribe con tus palabras por qué te conviene dejar pasar la pregunta.',
    objetar: 'Escribe con tus palabras el fundamento que darías al juez.',
    valida: 'Escribe con tus palabras por qué la pregunta procede.',
  }[correccion.proposito === 'pase' ? 'pase' : correccion.es_objetable ? 'objetar' : 'valida'];
  const evaluacion = registro.reescritura?.evaluacion;
  return h('section', { class: 'reescritura' },
    h('h3', {}, 'Reescribe el fundamento'),
    h('form', { onsubmit: (evento) => { evento.preventDefault(); alReescribir(area.value, boton, aviso); } },
      h('label', { for: 'reescritura' }, `${pedido} No suma puntos.`), area, aviso,
      evaluacion && h('p', { role: 'status' }, h('strong', {}, evaluacion.calidad === 'valido'
        ? 'Ahora sí: el fundamento está completo.'
        : 'Todavía se puede mejorar. Corrígelo o continúa.')),
      evaluacion && detalleEvaluacion(evaluacion),
      h('div', { class: 'acciones' }, boton)));
}

function revision(registro, alRevisar) {
  if (registro.revision) {
    return h('details', { class: 'revision', open: true },
      h('summary', {}, 'Calificación marcada para revisión'),
      registro.revision.motivo && h('p', {}, registro.revision.motivo),
      h('button', { type: 'button', class: 'boton', onclick: () => alRevisar(null) }, 'Quitar la marca'));
  }
  const motivo = h('textarea', { id: 'motivo', rows: 2, maxlength: 500 });
  return h('details', { class: 'revision' },
    h('summary', {}, 'No estoy de acuerdo con esta calificación'),
    h('label', { for: 'motivo' }, 'Motivo (opcional). El puntaje no cambia; podrás exportar tus marcas desde Resultados.'),
    motivo,
    h('button', { type: 'button', class: 'boton', onclick: () => alRevisar(motivo.value) }, 'Marcar para revisión'));
}

const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
