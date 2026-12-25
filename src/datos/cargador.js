// Lee los archivos JSON. Las rutas son relativas a este módulo para que funcionen
// tanto en la raíz de un servidor como en una subcarpeta de GitHub Pages.

const DATOS = new URL('../../data/', import.meta.url);

export const cargarIndice = () => leer('indice.json');
export const cargarCausales = () => leer('causales.json');

export async function cargarCaso(id) {
  const { casos } = await cargarIndice();
  if (!casos.some((caso) => caso.id === id)) throw new Error('Ese caso no existe.');
  return leer(`casos/${id}.json`);
}

async function leer(ruta) {
  const respuesta = await fetch(new URL(ruta, DATOS));
  if (!respuesta.ok) throw new Error(`No se pudo cargar ${ruta} (error ${respuesta.status}).`);
  return respuesta.json();
}
