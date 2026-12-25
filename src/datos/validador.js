// Valida un caso: primero el esquema y luego las reglas que el esquema no puede expresar.

import { conceptosAplicables, evaluarLocal } from '../evaluador/evaluador-local.js';
import { validarEsquema } from './esquema-json.js';

export function validarCaso(caso, esquema) {
  const errores = validarEsquema(esquema, caso);
  // Si la estructura está mal, las reglas de coherencia solo producirían errores confusos.
  return errores.length > 0 ? errores : validarCoherencia(caso);
}

export function validarCoherencia(caso) {
  const errores = [];
  const fragmentos = caso.declaraciones_previas.flatMap((d) => d.fragmentos.map((f) => f.id));
  const declarantes = new Map(caso.declarantes.map((d) => [d.id, d]));

  repetidos(caso.declarantes.map((d) => d.id), 'declarante', errores);
  repetidos(caso.declaraciones_previas.map((d) => d.id), 'declaración previa', errores);
  repetidos(fragmentos, 'fragmento', errores);
  repetidos(caso.turnos.map((t) => t.id), 'turno', errores);
  for (const previa of caso.declaraciones_previas) {
    if (!declarantes.has(previa.declarante)) errores.push(`${previa.id}: el declarante "${previa.declarante}" no existe`);
  }

  const validas = caso.turnos.map((t) => !t.es_objetable);
  const proporcion = validas.filter(Boolean).length / validas.length;
  if (proporcion < 0.3 || proporcion > 0.4) {
    errores.push(`Las preguntas válidas son el ${Math.round(proporcion * 100)} %; deben estar entre el 30 % y el 40 %`);
  }
  if (validas.every((v, i) => i === 0 || v !== validas[i - 1])) {
    errores.push('Las preguntas válidas y objetables se alternan siempre; varía el orden');
  }

  for (const turno of caso.turnos) {
    errores.push(...validarTurno(turno, declarantes, fragmentos, caso.rol_usuario).map((e) => `${turno.id}: ${e}`));
  }
  return errores;
}

function validarTurno(turno, declarantes, fragmentos, rolUsuario) {
  const errores = [];
  const declarante = declarantes.get(turno.declarante);
  if (!declarante) {
    errores.push(`el declarante "${turno.declarante}" no existe`);
  } else if (declarante.condicion !== 'acusado') {
    // Pregunta la contraparte: es directo si ella ofreció al declarante.
    const esperado = declarante.ofrecido_por === rolUsuario ? 'contrainterrogatorio' : 'directo';
    if (turno.tipo_examen !== esperado) errores.push(`el tipo de examen debe ser "${esperado}"`);
  }
  for (const referencia of turno.referencias) {
    if (!fragmentos.includes(referencia)) errores.push(`la referencia "${referencia}" no existe`);
  }
  repetidos(turno.opciones_fundamento.map((o) => o.id), 'opción', errores);
  repetidos(turno.conceptos_clave.map((c) => c.id), 'concepto', errores);

  const causales = turno.es_objetable
    ? [turno.causal_principal, ...turno.causales_alternativas.map((a) => a.causal)]
    : [null];
  repetidos(causales, 'causal', errores);
  for (const causal of causales) {
    if (!conceptosAplicables(turno.conceptos_clave, causal).some((c) => c.obligatorio)) {
      errores.push(`no hay conceptos obligatorios para "${causal}"`);
    }
    if (causal && !turno.opciones_fundamento.some((o) => o.calidad === 'solido' && o.causales?.includes(causal))) {
      errores.push(`falta una opción sólida para "${causal}"`);
    }
    compararConOpciones({ proposito: 'fundamento', turno, causal }, turno.opciones_fundamento, errores);
  }
  comprobarModelo({ proposito: 'fundamento', turno, causal: turno.causal_principal }, turno.fundamento_modelo, errores);

  if (turno.pase_tactico) {
    repetidos(turno.pase_tactico.opciones.map((o) => o.id), 'opción de pase', errores);
    if (!turno.pase_tactico.opciones.some((o) => o.calidad === 'solido')) errores.push('falta una opción sólida de pase');
    if (!turno.pase_tactico.conceptos_clave.some((c) => c.obligatorio)) errores.push('el pase no tiene conceptos obligatorios');
    const solicitud = { proposito: 'pase', turno, causal: null };
    compararConOpciones(solicitud, turno.pase_tactico.opciones, errores);
    comprobarModelo(solicitud, turno.pase_tactico.justificacion_modelo, errores);
  }
  return errores;
}

function comprobarModelo(solicitud, texto, errores) {
  const { calidad, faltantes } = evaluarLocal({ ...solicitud, respuesta: { tipo: 'texto', texto } });
  if (calidad !== 'valido') {
    errores.push(`el modelo de ${solicitud.proposito} no contiene: ${faltantes.join('; ') || 'texto suficiente'}`);
  }
}

/** El texto de cada opción, escrito a mano, debe calificar igual que la opción elegida. */
function compararConOpciones(solicitud, opciones, errores) {
  for (const { id, texto } of opciones) {
    const comoOpcion = evaluarLocal({ ...solicitud, respuesta: { tipo: 'opcion', id } }).calidad === 'valido';
    const comoTexto = evaluarLocal({ ...solicitud, respuesta: { tipo: 'texto', texto } }).calidad === 'valido';
    if (comoOpcion !== comoTexto) {
      errores.push(`la opción "${id}" de ${solicitud.proposito} (${solicitud.causal ?? 'sin causal'}) califica distinto como texto: revisa conceptos_clave`);
    }
  }
}

function repetidos(ids, nombre, errores) {
  for (const id of new Set(ids.filter((valor, i) => ids.indexOf(valor) !== i))) {
    errores.push(`${nombre} repetido: "${id}"`);
  }
}
