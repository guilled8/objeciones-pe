// Utilidades mínimas para construir la interfaz. Todo el texto entra como texto, nunca como HTML.

export function h(etiqueta, atributos = {}, ...hijos) {
  const elemento = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (nombre.startsWith('on')) elemento.addEventListener(nombre.slice(2), valor);
    else if (nombre in elemento && ['value', 'checked', 'disabled', 'hidden', 'open'].includes(nombre)) elemento[nombre] = valor;
    else elemento.setAttribute(nombre, valor === true ? '' : valor);
  }
  elemento.append(...hijos.flat(Infinity).filter((hijo) => hijo !== null && hijo !== undefined && hijo !== false));
  return elemento;
}

/** Copia barajada de una lista. */
export function barajar(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/** Lleva el foco a un título para que el lector de pantalla anuncie el cambio. */
export function enfocar(elemento) {
  elemento.setAttribute('tabindex', '-1');
  elemento.focus({ preventScroll: true });
  elemento.scrollIntoView({ block: 'nearest' });
}
