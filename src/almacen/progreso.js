// Progreso guardado en el navegador. Si localStorage no está disponible, funciona en memoria.

const CLAVE = 'objeciones-pe';
const VACIO = { version: 1, preferencias: { temporizador: false }, sesiones: {}, historial: [] };

export function crearProgreso(almacen) {
  let datos = leer(almacen);
  let persistente = Boolean(almacen);

  function guardar() {
    try {
      almacen.setItem(CLAVE, JSON.stringify(datos));
      persistente = true;
    } catch {
      persistente = false;
    }
  }

  return {
    /** false si el último intento de guardar falló. */
    get persistente() { return persistente; },
    get preferencias() { return datos.preferencias; },
    get historial() { return datos.historial; },

    guardarPreferencias(cambios) {
      datos = { ...datos, preferencias: { ...datos.preferencias, ...cambios } };
      guardar();
    },

    /** Sesión en curso de un caso, o null si no hay o ya no corresponde al contenido del caso. */
    sesion(caso) {
      const estado = datos.sesiones[caso.id];
      return estado && esCompatible(estado, caso) ? estado : null;
    },

    /** Número de turnos jugados por caso en las sesiones en curso. */
    avances() {
      return Object.fromEntries(Object.entries(datos.sesiones).map(([id, s]) => [id, s.registros.length]));
    },

    guardarSesion(estado) {
      datos = { ...datos, sesiones: { ...datos.sesiones, [estado.caso_id]: estado } };
      guardar();
    },

    /** Pasa la sesión al historial. Las que no tienen turnos jugados se descartan. */
    archivar(estado, fecha = new Date()) {
      const { [estado.caso_id]: _, ...sesiones } = datos.sesiones;
      const entrada = {
        caso_id: estado.caso_id,
        fecha: fecha.toISOString(),
        completa: estado.fase === 'fin',
        temporizador: estado.temporizador,
        registros: estado.registros,
      };
      datos = {
        ...datos,
        sesiones,
        historial: estado.registros.length > 0 ? [...datos.historial, entrada] : datos.historial,
      };
      guardar();
    },

    /** Todos los registros: primero los archivados y luego los de sesiones en curso. */
    registros() {
      return [
        ...datos.historial.flatMap((entrada) => entrada.registros),
        ...Object.values(datos.sesiones).flatMap((sesion) => sesion.registros),
      ];
    },

    borrarResultados() {
      datos = { ...VACIO, preferencias: datos.preferencias };
      guardar();
    },
  };
}

/** Devuelve localStorage, o null si el navegador lo bloquea. */
export function almacenDelNavegador() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function leer(almacen) {
  try {
    const datos = JSON.parse(almacen.getItem(CLAVE));
    if (datos?.version === 1 && Array.isArray(datos.historial) && datos.sesiones) {
      return { ...VACIO, ...datos, preferencias: { ...VACIO.preferencias, ...datos.preferencias } };
    }
  } catch {
    // Sin almacenamiento o con datos dañados se empieza de cero.
  }
  return VACIO;
}

function esCompatible(estado, caso) {
  return estado.version === 1
    && Array.isArray(estado.registros)
    && estado.indice < caso.turnos.length
    && estado.registros.length === estado.indice + (estado.fase === 'resultado' ? 1 : 0)
    && estado.registros.every((registro, i) => registro.turno_id === caso.turnos[i].id);
}
