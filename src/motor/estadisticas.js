// Resumen para el panel. Acepta registros de una o de varias sesiones, en orden cronológico.

import { DECISIONES } from './puntaje.js';

export function resumir(registros) {
  const total = registros.length;
  const contar = (condicion) => registros.filter(condicion).length;
  const sinError = contar((r) => r.sin_error);
  const falsosPositivos = contar((r) => r.falso_positivo);
  const falsosNegativos = contar((r) => r.falso_negativo);
  return {
    turnos: total,
    puntaje: registros.reduce((suma, r) => suma + r.puntos, 0),
    // Turnos resueltos sin ningún error: decisión, causal y fundamento.
    precision: proporcion(sinError, total),
    // Turnos en que se distinguió bien la pregunta válida de la objetable.
    precision_decision: proporcion(total - falsosPositivos - falsosNegativos, total),
    falsos_positivos: falsosPositivos,
    falsos_negativos: falsosNegativos,
    tiempos_agotados: contar((r) => r.agotado),
    en_revision: contar((r) => r.revision),
    ...rachas(registros),
    por_causal: porCausal(registros),
  };
}

function rachas(registros) {
  let actual = 0;
  let mejor = 0;
  for (const registro of registros) {
    actual = registro.sin_error ? actual + 1 : 0;
    mejor = Math.max(mejor, actual);
  }
  return { racha_actual: actual, racha_mejor: mejor };
}

/**
 * Resultados por causal. Los turnos objetables se agrupan por su causal principal;
 * las objeciones indebidas, por la causal que invocó el usuario.
 */
function porCausal(registros) {
  const grupos = {};
  const grupo = (causal) => (grupos[causal] ??= {
    turnos: 0,
    objetados: 0,
    causal_correcta: 0,
    completos: 0,
    sin_error: 0,
    pases: 0,
    omitidos: 0,
    objeciones_indebidas: 0,
    confundida_con: {},
  });
  for (const r of registros) {
    if (!r.es_objetable) {
      if (r.falso_positivo) grupo(r.causal).objeciones_indebidas += 1;
      continue;
    }
    const g = grupo(r.causal_principal);
    g.turnos += 1;
    if (r.sin_error) g.sin_error += 1;
    if (r.falso_negativo) {
      g.omitidos += 1;
    } else if (r.decision === DECISIONES.PASE_TACTICO) {
      g.pases += 1;
    } else {
      g.objetados += 1;
      if (r.causal_correcta) g.causal_correcta += 1;
      else g.confundida_con[r.causal] = (g.confundida_con[r.causal] ?? 0) + 1;
      if (r.sin_error) g.completos += 1;
    }
  }
  return grupos;
}

function proporcion(parte, total) {
  return total === 0 ? null : parte / total;
}
