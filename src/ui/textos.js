// Nombres visibles de los códigos que usan los datos y el motor.

export const PARTE = { fiscalia: 'Fiscalía', defensa: 'Defensa' };
export const PARTE_ARTICULO = { fiscalia: 'la Fiscalía', defensa: 'la defensa' };
export const CONTRAPARTE = { fiscalia: 'defensa', defensa: 'fiscalia' };
export const NIVEL = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' };
export const EXAMEN = { directo: 'Examen directo', contrainterrogatorio: 'Contrainterrogatorio' };
export const BASE = {
  legal_expresa: 'Base legal expresa',
  tecnica_litigacion: 'Técnica de litigación',
  mixta: 'Base mixta: ley y técnica de litigación',
};
export const RELACION = { expresa: 'regla expresa', por_remision: 'por remisión', apoyo: 'solo de apoyo' };

export const CATEGORIA = {
  objecion_completa: { titulo: 'Objeción bien planteada', tono: 'bien' },
  valida_respetada: { titulo: 'Bien: la pregunta era válida', tono: 'bien' },
  pase_valido: { titulo: 'Buen pase táctico', tono: 'bien' },
  fundamento_debil: { titulo: 'Causal correcta, fundamento insuficiente', tono: 'medio' },
  pase_debil: { titulo: 'Pase táctico con justificación insuficiente', tono: 'medio' },
  causal_erronea: { titulo: 'Era objetable, pero por otra causal', tono: 'medio' },
  omision: { titulo: 'La pregunta era objetable', tono: 'mal' },
  objecion_indebida: { titulo: 'La pregunta era válida', tono: 'mal' },
};

export function descripcionDeclarante(declarante) {
  if (declarante.condicion === 'acusado') return 'parte acusada';
  return `${declarante.condicion} de ${PARTE_ARTICULO[declarante.ofrecido_por]}`;
}

export const conSigno = (puntos) => (puntos > 0 ? `+${puntos}` : `${puntos}`.replace('-', '−'));
export const porcentaje = (valor) => (valor === null ? 'sin datos' : `${Math.round(valor * 100)} %`);
export const plural = (cantidad, singular, otros = `${singular}s`) => `${cantidad} ${cantidad === 1 ? singular : otros}`;
