// Cliente del evaluador con LLM. Habla con tu servidor (servidor/evaluador-llm.mjs),
// nunca con el proveedor: en el navegador no hay claves.

const ESPERA_MAXIMA_MS = 30_000;

/**
 * @param {{url: string, casoId: string, pedir?: typeof fetch}} opciones
 * @returns {import('./evaluador.js').Evaluador}
 */
export function crearEvaluadorLLM({ url, casoId, pedir = (...args) => fetch(...args) }) {
  return {
    async evaluar({ proposito, turno, causal, respuesta }) {
      const contestacion = await pedir(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          caso_id: casoId, turno_id: turno.id, proposito, causal, texto: respuesta.texto,
        }),
        signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
      });
      if (!contestacion.ok) throw new Error(`El evaluador respondió con error ${contestacion.status}.`);
      return { ...(await contestacion.json()), origen: 'llm' };
    },
  };
}
