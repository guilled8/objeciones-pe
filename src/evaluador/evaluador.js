// Contrato común del evaluador local y del evaluador con LLM.

import { CALIDADES } from '../motor/puntaje.js';

/**
 * @typedef {{tipo:'texto', texto:string} | {tipo:'opcion', id:string}} Respuesta
 *
 * @typedef {object} Solicitud
 * @property {'fundamento'|'pase'} proposito Qué se evalúa: el fundamento o la justificación del pase táctico.
 * @property {object} turno Turno completo del caso.
 * @property {string|null} causal Causal que se fundamenta. Es null en un pase y en una pregunta válida.
 * @property {Respuesta} respuesta
 *
 * @typedef {object} Evaluacion
 * @property {'valido'|'debil'|'invalido'} calidad
 * @property {string[]} presentes Conceptos encontrados.
 * @property {string[]} faltantes Conceptos obligatorios que faltan.
 * @property {string|null} comentario
 * @property {string} origen Quién evaluó: 'local', 'opcion' o 'llm'.
 *
 * @typedef {{evaluar: (solicitud: Solicitud) => Promise<Evaluacion>}} Evaluador
 */

/** Devuelve la evaluación si cumple el contrato; si no, lanza un error. */
export function comprobarEvaluacion(evaluacion) {
  const listaDeTextos = (valor) => Array.isArray(valor) && valor.every((v) => typeof v === 'string');
  const valida = evaluacion !== null
    && typeof evaluacion === 'object'
    && CALIDADES.includes(evaluacion.calidad)
    && listaDeTextos(evaluacion.presentes)
    && listaDeTextos(evaluacion.faltantes)
    && (evaluacion.comentario === null || typeof evaluacion.comentario === 'string')
    && typeof evaluacion.origen === 'string';
  if (!valida) throw new TypeError('El evaluador devolvió un resultado con formato no válido.');
  return evaluacion;
}

/**
 * Usa el evaluador principal y, si falla o responde mal, el de respaldo.
 * Las opciones ya tienen su calidad en el caso, así que van directo al respaldo.
 *
 * @param {Evaluador} principal
 * @param {Evaluador} respaldo
 * @param {(error: Error) => void} [alFallar]
 * @returns {Evaluador}
 */
export function conRespaldo(principal, respaldo, alFallar = () => {}) {
  return {
    async evaluar(solicitud) {
      if (solicitud.respuesta.tipo === 'opcion') return respaldo.evaluar(solicitud);
      try {
        return comprobarEvaluacion(await principal.evaluar(solicitud));
      } catch (error) {
        alFallar(error);
        return respaldo.evaluar(solicitud);
      }
    },
  };
}
