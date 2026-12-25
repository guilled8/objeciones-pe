// Validador mínimo de JSON Schema. Cubre solo las palabras clave que usa schemas/caso.schema.json
// y falla ante cualquier otra, para que una regla nueva nunca se ignore en silencio.

const ANOTACIONES = new Set(['$schema', '$id', '$defs', 'title', 'description', 'examples', 'then', 'else']);

const REGLAS = {
  $ref: (ref, dato, ruta, raiz) => revisar(resolver(ref, raiz), dato, ruta, raiz),
  type: (tipo, dato, ruta) => (esTipo(dato, tipo) ? [] : [`${ruta}: debe ser ${tipo}`]),
  const: (valor, dato, ruta) => (dato === valor ? [] : [`${ruta}: debe ser ${JSON.stringify(valor)}`]),
  enum: (valores, dato, ruta) => (valores.includes(dato) ? [] : [`${ruta}: ${JSON.stringify(dato)} no es un valor permitido`]),
  minLength: (minimo, dato, ruta) => (typeof dato !== 'string' || dato.length >= minimo ? [] : [`${ruta}: texto vacío o muy corto`]),
  pattern: (patron, dato, ruta) => (typeof dato !== 'string' || new RegExp(patron, 'u').test(dato) ? [] : [`${ruta}: "${dato}" no cumple el formato ${patron}`]),
  required: (claves, dato, ruta) => (esTipo(dato, 'object')
    ? claves.filter((clave) => !Object.hasOwn(dato, clave)).map((clave) => `${ruta}: falta "${clave}"`)
    : []),
  properties: (propiedades, dato, ruta, raiz) => (esTipo(dato, 'object')
    ? Object.entries(propiedades).flatMap(([clave, esquema]) => (
      Object.hasOwn(dato, clave) ? revisar(esquema, dato[clave], `${ruta}.${clave}`, raiz) : []))
    : []),
  additionalProperties: (permitido, dato, ruta, raiz, esquema) => {
    if (permitido !== false) throw new Error('Solo se admite additionalProperties: false.');
    if (!esTipo(dato, 'object')) return [];
    return Object.keys(dato)
      .filter((clave) => !Object.hasOwn(esquema.properties ?? {}, clave))
      .map((clave) => `${ruta}: la propiedad "${clave}" no está permitida`);
  },
  items: (esquema, dato, ruta, raiz) => (Array.isArray(dato)
    ? dato.flatMap((elemento, i) => revisar(esquema, elemento, `${ruta}[${i}]`, raiz))
    : []),
  minItems: (minimo, dato, ruta) => (!Array.isArray(dato) || dato.length >= minimo ? [] : [`${ruta}: necesita al menos ${minimo} elementos`]),
  maxItems: (maximo, dato, ruta) => (!Array.isArray(dato) || dato.length <= maximo ? [] : [`${ruta}: admite como máximo ${maximo} elementos`]),
  contains: (esquema, dato, ruta, raiz) => (
    !Array.isArray(dato) || dato.some((elemento) => revisar(esquema, elemento, ruta, raiz).length === 0)
      ? []
      : [`${ruta}: falta un elemento que cumpla ${JSON.stringify(esquema)}`]),
  allOf: (esquemas, dato, ruta, raiz) => esquemas.flatMap((esquema) => revisar(esquema, dato, ruta, raiz)),
  anyOf: (esquemas, dato, ruta, raiz) => {
    const intentos = esquemas.map((esquema) => revisar(esquema, dato, ruta, raiz));
    return intentos.some((errores) => errores.length === 0) ? [] : intentos[0];
  },
  if: (condicion, dato, ruta, raiz, esquema) => {
    const rama = revisar(condicion, dato, ruta, raiz).length === 0 ? esquema.then : esquema.else;
    return rama ? revisar(rama, dato, ruta, raiz) : [];
  },
};

/** Devuelve la lista de errores; vacía si el dato cumple el esquema. */
export function validarEsquema(esquema, dato) {
  return revisar(esquema, dato, '$', esquema);
}

function revisar(esquema, dato, ruta, raiz) {
  return Object.entries(esquema).flatMap(([clave, valor]) => {
    if (ANOTACIONES.has(clave)) return [];
    if (!Object.hasOwn(REGLAS, clave)) throw new Error(`Palabra clave de JSON Schema no implementada: ${clave}`);
    return REGLAS[clave](valor, dato, ruta, raiz, esquema);
  });
}

function resolver(ref, raiz) {
  const nombre = /^#\/\$defs\/(\w+)$/.exec(ref)?.[1];
  const definicion = nombre && raiz.$defs?.[nombre];
  if (!definicion) throw new Error(`Referencia no encontrada: ${ref}`);
  return definicion;
}

function esTipo(dato, tipo) {
  switch (tipo) {
    case 'object': return dato !== null && typeof dato === 'object' && !Array.isArray(dato);
    case 'array': return Array.isArray(dato);
    case 'null': return dato === null;
    case 'string':
    case 'boolean': return typeof dato === tipo;
    default: throw new Error(`Tipo no implementado: ${tipo}`);
  }
}
