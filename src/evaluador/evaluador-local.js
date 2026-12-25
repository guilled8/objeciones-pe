// Evaluador sin conexión: compara el texto con los conceptos clave del turno.
// No entiende el argumento; por eso la interfaz permite marcar la calificación para revisión.

import { contarPalabras, contieneVariante, palabras } from './normalizar.js';

export const MINIMO_PALABRAS = 4;

const CALIDAD_DE_OPCION = { solido: 'valido', debil: 'debil', invalido: 'invalido' };

export const evaluadorLocal = {
  /** @type {import('./evaluador.js').Evaluador['evaluar']} */
  async evaluar(solicitud) {
    return evaluarLocal(solicitud);
  },
};

/** Versión síncrona, útil para pruebas y para el validador de casos. */
export function evaluarLocal({ proposito, turno, causal = null, respuesta }) {
  const fuente = proposito === 'pase'
    ? { conceptos: turno.pase_tactico.conceptos_clave, opciones: turno.pase_tactico.opciones }
    : { conceptos: turno.conceptos_clave, opciones: turno.opciones_fundamento };
  return respuesta.tipo === 'opcion'
    ? evaluarOpcion(fuente.opciones, respuesta.id, causal)
    : evaluarTexto(fuente.conceptos, respuesta.texto, causal);
}

/** Conceptos que se exigen para una causal. Sin `causales`, el concepto se aplica a todas. */
export function conceptosAplicables(conceptos, causal) {
  return conceptos.filter((c) => !c.causales || causal === null || c.causales.includes(causal));
}

function evaluarOpcion(opciones, id, causal) {
  const opcion = opciones.find((o) => o.id === id);
  if (!opcion) throw new RangeError(`Opción desconocida: ${id}`);
  const otraCausal = opcion.calidad === 'solido' && opcion.causales && !opcion.causales.includes(causal);
  return {
    calidad: otraCausal ? 'debil' : CALIDAD_DE_OPCION[opcion.calidad],
    presentes: [],
    faltantes: [],
    comentario: otraCausal ? 'El fundamento es correcto, pero sustenta otra causal.' : null,
    origen: 'opcion',
  };
}

function evaluarTexto(conceptos, texto, causal) {
  const lista = palabras(texto);
  const presentes = [];
  const faltantes = [];
  let obligatoriosPresentes = 0;
  let obligatoriosFaltantes = 0;
  for (const concepto of conceptosAplicables(conceptos, causal)) {
    const presente = concepto.variantes.some((variante) => contieneVariante(lista, variante));
    if (presente) presentes.push(concepto.etiqueta);
    else if (concepto.obligatorio) faltantes.push(concepto.etiqueta);
    if (concepto.obligatorio) presente ? obligatoriosPresentes++ : obligatoriosFaltantes++;
  }
  const muyBreve = contarPalabras(texto) < MINIMO_PALABRAS;
  let calidad = 'invalido';
  if (obligatoriosPresentes > 0) {
    calidad = obligatoriosFaltantes === 0 && !muyBreve ? 'valido' : 'debil';
  }
  return {
    calidad,
    presentes,
    faltantes,
    comentario: muyBreve ? 'Desarrolla el fundamento en una frase completa.' : null,
    origen: 'local',
  };
}
