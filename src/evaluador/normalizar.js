// Convierte texto en palabras comparables y busca variantes de conceptos.

const LIMITE = '|';
const NEGACIONES = new Set(['no', 'nunca', 'ni', 'tampoco', 'sin', 'jamas']);
// Una variante que empieza así ya es negativa: "no hay nada que aclarar" la confirma, no la niega.
const INICIOS_NEGATIVOS = new Set([...NEGACIONES, 'nada', 'ningun', 'ninguna']);
// Palabras que pueden ir entre la negación y lo negado: "no se acreditó", "no es sugestiva".
const ENLACES = new Set(['es', 'son', 'fue', 'era', 'esta', 'hay', 'se', 'le', 'lo', 'la', 'me', 'un', 'una']);

/** Minúsculas, sin tildes (conserva la ñ) y con los signos de puntuación como límites de frase. */
export function palabras(texto) {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/n\u0303/g, 'ñ')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[:.](?=\d)/g, '$1 ')
    .replace(/[.,;:!?¡¿()\n]+/g, ` ${LIMITE} `)
    .split(/[^a-z0-9ñ|]+/)
    .filter(Boolean);
}

export function contarPalabras(texto) {
  return palabras(texto).filter((palabra) => palabra !== LIMITE).length;
}

/**
 * Busca una variante en el texto. Las palabras de hasta 3 letras deben coincidir enteras;
 * las demás, con el inicio de la palabra ("atribuy" encuentra "atribuye").
 * Una coincidencia negada no cuenta, salvo que la propia variante sea negativa.
 */
export function contieneVariante(listaPalabras, variante) {
  const partes = variante.split(' ');
  const varianteNegativa = INICIOS_NEGATIVOS.has(partes[0]);
  return listaPalabras.some((_, inicio) => {
    const coincide = partes.every((parte, i) => {
      const palabra = listaPalabras[inicio + i];
      return parte.length <= 3 ? palabra === parte : palabra?.startsWith(parte);
    });
    return coincide && (varianteNegativa || !estaNegada(listaPalabras, inicio));
  });
}

function estaNegada(lista, inicio) {
  let i = inicio - 1;
  while (i >= 0 && ENLACES.has(lista[i])) i -= 1;
  return NEGACIONES.has(lista[i]);
}
