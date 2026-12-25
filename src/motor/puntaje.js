// Reglas de puntaje y decisión simulada del juez. Funciones puras, sin DOM.

export const DECISIONES = Object.freeze({
  OBJETAR: 'objetar',
  NO_OBJETAR: 'no_objetar',
  PASE_TACTICO: 'pase_tactico',
});

export const PUNTOS = Object.freeze({
  CAUSAL_Y_FUNDAMENTO: 15,
  CAUSAL_SIN_FUNDAMENTO: 8,
  CAUSAL_ERRONEA: 3,
  OMISION: -10,
  VALIDA_SIN_OBJETAR: 10,
  VALIDA_OBJETADA: -8,
  PASE_VALIDO: 10,
  PASE_DEBIL: 3,
  BONUS_TIEMPO: 3,
});

export const CALIDADES = Object.freeze(['valido', 'debil', 'invalido']);

/** Indica si la causal es la principal o una de las alternativas del turno. */
export function esCausalCorrecta(turno, causal) {
  if (!turno.es_objetable || !causal) return false;
  return causal === turno.causal_principal
    || turno.causales_alternativas.some((alternativa) => alternativa.causal === causal);
}

/** Indica qué debe escribir el usuario después de decidir: 'fundamento', 'justificacion' o null. */
export function siguientePaso(turno, decision) {
  if (decision === DECISIONES.OBJETAR) return 'fundamento';
  if (decision === DECISIONES.PASE_TACTICO && turno.admite_pase_tactico) return 'justificacion';
  return null;
}

/**
 * Indica si el puntaje depende de lo que se escribió. No depende cuando la pregunta
 * era válida o la causal es errónea: esos resultados son fijos.
 */
export function dependeDeCalidad(turno, decision, causal) {
  if (decision === DECISIONES.OBJETAR) return esCausalCorrecta(turno, causal);
  return siguientePaso(turno, decision) === 'justificacion';
}

/**
 * Califica un turno.
 *
 * @param {object} turno Turno del caso.
 * @param {object} jugada
 * @param {string} jugada.decision Uno de DECISIONES.
 * @param {string|null} [jugada.causal] Causal elegida, si objetó.
 * @param {string|null} [jugada.calidad] Una de CALIDADES. Solo hace falta si dependeDeCalidad() es true.
 * @param {boolean} [jugada.aTiempo] true solo si el temporizador estaba activo y decidió antes de que venciera.
 * @returns {{puntos:number, base:number, bonus:number, categoria:string, sin_error:boolean,
 *   falso_positivo:boolean, falso_negativo:boolean}}
 */
export function calificar(turno, { decision, causal = null, calidad = null, aTiempo = false }) {
  if (!Object.values(DECISIONES).includes(decision)) {
    throw new RangeError(`Decisión desconocida: ${decision}`);
  }
  if (decision === DECISIONES.OBJETAR && !causal) {
    throw new RangeError('Para objetar hay que elegir una causal.');
  }
  if (dependeDeCalidad(turno, decision, causal) && !CALIDADES.includes(calidad)) {
    throw new RangeError(`Falta la calidad del fundamento o no es válida: ${calidad}`);
  }

  const [categoria, base] = clasificar(turno, decision, causal, calidad);
  const bonus = aTiempo && base === PUNTOS.CAUSAL_Y_FUNDAMENTO ? PUNTOS.BONUS_TIEMPO : 0;
  return {
    puntos: base + bonus,
    base,
    bonus,
    categoria,
    sin_error: ['objecion_completa', 'valida_respetada', 'pase_valido'].includes(categoria),
    falso_positivo: categoria === 'objecion_indebida',
    falso_negativo: categoria === 'omision',
  };
}

function clasificar(turno, decision, causal, calidad) {
  if (!turno.es_objetable) {
    // El pase táctico en una pregunta válida equivale a no objetar.
    return decision === DECISIONES.OBJETAR
      ? ['objecion_indebida', PUNTOS.VALIDA_OBJETADA]
      : ['valida_respetada', PUNTOS.VALIDA_SIN_OBJETAR];
  }
  if (decision === DECISIONES.PASE_TACTICO && turno.admite_pase_tactico) {
    return calidad === 'valido'
      ? ['pase_valido', PUNTOS.PASE_VALIDO]
      : ['pase_debil', PUNTOS.PASE_DEBIL];
  }
  if (decision !== DECISIONES.OBJETAR) return ['omision', PUNTOS.OMISION];
  if (!esCausalCorrecta(turno, causal)) return ['causal_erronea', PUNTOS.CAUSAL_ERRONEA];
  return calidad === 'valido'
    ? ['objecion_completa', PUNTOS.CAUSAL_Y_FUNDAMENTO]
    : ['fundamento_debil', PUNTOS.CAUSAL_SIN_FUNDAMENTO];
}

export const MOTIVACION_CAUSAL_ERRONEA =
  'No ha lugar por la causal invocada. Que el declarante conteste.';

export const AVISO_CAUSAL_ERRONEA =
  'En la simulación, el juez resuelve solo sobre la causal que invocaste. En una audiencia real podría rechazar la pregunta prohibida de oficio (arts. 170.6 y 376.3 CPP).';

/**
 * Decisión del juez ante lo que hizo el usuario.
 * `resultado` es null si no hubo objeción. `respuesta` es null si la pregunta fue rechazada.
 */
export function resolverJuez(turno, { decision, causal = null }) {
  if (decision !== DECISIONES.OBJETAR) {
    return { resultado: null, motivacion: null, aviso: null, respuesta: turno.respuesta };
  }
  if (turno.es_objetable && !esCausalCorrecta(turno, causal)) {
    return {
      resultado: 'no_ha_lugar',
      motivacion: MOTIVACION_CAUSAL_ERRONEA,
      aviso: AVISO_CAUSAL_ERRONEA,
      respuesta: turno.respuesta,
    };
  }
  const { resultado, motivacion } = turno.decision_juez;
  return {
    resultado,
    motivacion,
    aviso: null,
    respuesta: resultado === 'ha_lugar' ? null : turno.respuesta,
  };
}
