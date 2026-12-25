// Estados de un entrenamiento. Cada función recibe el estado y devuelve uno nuevo,
// que se puede guardar tal cual en JSON.
//
//   decision ─► fundamento ─────┐
//      │   └──► justificacion ──┤
//      └────────────────────────┴─► resultado ─► (siguiente turno) decision │ fin

import { DECISIONES, calificar, dependeDeCalidad, esCausalCorrecta, resolverJuez, siguientePaso } from './puntaje.js';

export const SEGUNDOS_PARA_DECIDIR = 8;

export function crearSesion(caso, { temporizador = false } = {}) {
  return {
    version: 1,
    caso_id: caso.id,
    temporizador: Boolean(temporizador),
    indice: 0,
    fase: 'decision',
    jugada: null,
    registros: [],
  };
}

export function turnoActual(estado, caso) {
  comprobarCaso(estado, caso);
  return estado.fase === 'fin' ? null : caso.turnos[estado.indice];
}

export function registroActual(estado) {
  return estado.fase === 'resultado' ? estado.registros.at(-1) : null;
}

/**
 * Registra la decisión. Con el temporizador activo, `segundos` es obligatorio;
 * si llegó al límite, se registra "no objeta" sin importar la decisión recibida.
 */
export function decidir(estado, caso, { decision, segundos = null }) {
  exigirFase(estado, 'decision');
  const turno = turnoActual(estado, caso);
  if (estado.temporizador && !(Number.isFinite(segundos) && segundos >= 0)) {
    throw new RangeError('Con el temporizador activo hay que indicar los segundos.');
  }
  const agotado = estado.temporizador && segundos >= SEGUNDOS_PARA_DECIDIR;
  const jugada = {
    decision: agotado ? DECISIONES.NO_OBJETAR : decision,
    segundos: estado.temporizador ? segundos : null,
    agotado,
    a_tiempo: estado.temporizador && !agotado,
  };
  if (!Object.values(DECISIONES).includes(jugada.decision)) {
    throw new RangeError(`Decisión desconocida: ${decision}`);
  }
  const paso = siguientePaso(turno, jugada.decision);
  return paso
    ? { ...estado, fase: paso, jugada }
    : cerrarTurno(estado, turno, jugada, {});
}

/**
 * Tras objetar: registra causal y fundamento. Solo se evalúa el fundamento si la causal es correcta;
 * en los demás casos `evaluacion` queda en null.
 */
export async function fundamentar(estado, caso, { causal, respuesta }, evaluador) {
  exigirFase(estado, 'fundamento');
  if (!causal) throw new RangeError('Para objetar hay que elegir una causal.');
  exigirRespuesta(respuesta);
  const turno = turnoActual(estado, caso);
  const evaluacion = dependeDeCalidad(turno, DECISIONES.OBJETAR, causal)
    ? await evaluador.evaluar({ proposito: 'fundamento', turno, causal, respuesta })
    : null;
  return cerrarTurno(estado, turno, estado.jugada, { causal, respuesta, evaluacion });
}

/** Tras un pase táctico en un turno que lo admite: evalúa la justificación. */
export async function justificar(estado, caso, { respuesta }, evaluador) {
  exigirFase(estado, 'justificacion');
  exigirRespuesta(respuesta);
  const turno = turnoActual(estado, caso);
  const evaluacion = await evaluador.evaluar({ proposito: 'pase', turno, causal: null, respuesta });
  return cerrarTurno(estado, turno, estado.jugada, { respuesta, evaluacion });
}

/** Reescritura obligatoria tras un error. No da puntos y se puede repetir. */
export async function reescribir(estado, caso, texto, evaluador) {
  exigirFase(estado, 'resultado');
  const registro = registroActual(estado);
  if (!registro.requiere_reescritura) throw new Error('Este turno no requiere reescritura.');
  const respuesta = { tipo: 'texto', texto };
  exigirRespuesta(respuesta);
  const turno = turnoActual(estado, caso);
  const evaluacion = await evaluador.evaluar({ ...objetivoReescritura(turno, registro), turno, respuesta });
  return conRegistro(estado, estado.registros.length - 1, { reescritura: { texto, evaluacion } });
}

/** Pasa al siguiente turno. Si hubo error, exige haber reescrito el fundamento. */
export function avanzar(estado, caso) {
  exigirFase(estado, 'resultado');
  comprobarCaso(estado, caso);
  const registro = registroActual(estado);
  if (registro.requiere_reescritura && !registro.reescritura) {
    throw new Error('Reescribe el fundamento antes de avanzar.');
  }
  const indice = estado.indice + 1;
  return { ...estado, indice, fase: indice < caso.turnos.length ? 'decision' : 'fin', jugada: null };
}

/** Marca una calificación para revisión. No cambia el puntaje. */
export function marcarRevision(estado, turnoId, motivo = '') {
  const posicion = estado.registros.findIndex((registro) => registro.turno_id === turnoId);
  if (posicion < 0) throw new RangeError(`El turno ${turnoId} todavía no tiene calificación.`);
  return conRegistro(estado, posicion, { revision: { motivo: motivo.trim() } });
}

export function quitarRevision(estado, turnoId) {
  const posicion = estado.registros.findIndex((registro) => registro.turno_id === turnoId);
  return posicion < 0 ? estado : conRegistro(estado, posicion, { revision: null });
}

/** Todo lo que la interfaz muestra al corregir un turno. */
export function retroalimentacion(turno, registro) {
  const objetivo = objetivoReescritura(turno, registro);
  return {
    es_objetable: turno.es_objetable,
    causal_correcta: turno.causal_principal,
    causales_alternativas: turno.causales_alternativas,
    proposito: objetivo.proposito,
    modelo: modeloPara(turno, objetivo),
    explicacion: turno.explicacion,
    riesgo_pase: objetivo.proposito === 'pase' ? turno.pase_tactico.riesgo : null,
    base: turno.base,
    decision_esperada: turno.decision_juez,
  };
}

function objetivoReescritura(turno, registro) {
  if (registro.decision === DECISIONES.PASE_TACTICO && turno.admite_pase_tactico) {
    return { proposito: 'pase', causal: null };
  }
  // Si acertó con una causal alternativa, se corrige sobre esa misma causal.
  const causal = esCausalCorrecta(turno, registro.causal) ? registro.causal : turno.causal_principal;
  return { proposito: 'fundamento', causal };
}

function modeloPara(turno, { proposito, causal }) {
  if (proposito === 'pase') return turno.pase_tactico.justificacion_modelo;
  if (causal === turno.causal_principal) return turno.fundamento_modelo;
  return turno.opciones_fundamento
    .find((opcion) => opcion.calidad === 'solido' && opcion.causales?.includes(causal)).texto;
}

function cerrarTurno(estado, turno, jugada, { causal = null, respuesta = null, evaluacion = null }) {
  const calificacion = calificar(turno, {
    decision: jugada.decision,
    causal,
    calidad: evaluacion?.calidad ?? null,
    aTiempo: jugada.a_tiempo,
  });
  const registro = {
    caso_id: estado.caso_id,
    turno_id: turno.id,
    es_objetable: turno.es_objetable,
    causal_principal: turno.causal_principal,
    decision: jugada.decision,
    segundos: jugada.segundos,
    agotado: jugada.agotado,
    causal,
    causal_correcta: esCausalCorrecta(turno, causal),
    respuesta,
    evaluacion,
    ...calificacion,
    juez: resolverJuez(turno, { decision: jugada.decision, causal }),
    requiere_reescritura: !calificacion.sin_error,
    reescritura: null,
    revision: null,
  };
  return { ...estado, fase: 'resultado', jugada: null, registros: [...estado.registros, registro] };
}

function conRegistro(estado, posicion, cambios) {
  return {
    ...estado,
    registros: estado.registros.map((registro, i) => (i === posicion ? { ...registro, ...cambios } : registro)),
  };
}

function exigirFase(estado, fase) {
  if (estado.fase !== fase) {
    throw new Error(`Acción no permitida: la sesión está en "${estado.fase}" y se esperaba "${fase}".`);
  }
}

function exigirRespuesta(respuesta) {
  const contenido = respuesta?.tipo === 'opcion' ? respuesta.id : respuesta?.texto;
  if (typeof contenido !== 'string' || !contenido.trim()) {
    throw new RangeError('Escribe el fundamento o elige una opción.');
  }
}

function comprobarCaso(estado, caso) {
  if (estado.caso_id !== caso.id) {
    throw new Error(`La sesión es del caso ${estado.caso_id}, no de ${caso.id}.`);
  }
}
