// Punto de entrada: rutas y unión de los módulos.

import { almacenDelNavegador, crearProgreso } from './almacen/progreso.js';
import { EVALUADOR_URL } from './config.js';
import { cargarCaso, cargarCausales, cargarIndice } from './datos/cargador.js';
import { conRespaldo } from './evaluador/evaluador.js';
import { crearEvaluadorLLM } from './evaluador/evaluador-llm.js';
import { evaluadorLocal } from './evaluador/evaluador-local.js';
import { resumir } from './motor/estadisticas.js';
import { crearSesion } from './motor/sesion.js';
import { enfocar, h } from './ui/dom.js';
import { vistaFicha } from './ui/expediente.js';
import { vistaInicio } from './ui/inicio.js';
import { vistaPanel } from './ui/panel.js';
import { montarAudiencia, vistaFin } from './ui/turno.js';

const app = document.getElementById('app');
const progreso = crearProgreso(almacenDelNavegador());
let desmontar = () => {};
let navegacion = 0;

globalThis.addEventListener('hashchange', () => navegar({ foco: true }));
navegar();

async function navegar({ foco = false } = {}) {
  const esta = ++navegacion;
  desmontar();
  desmontar = () => {};
  const [ruta, id] = location.hash.slice(1).split('/');
  marcarRuta(ruta === 'resultados' ? 'resultados' : 'inicio');
  try {
    const vista = await crearVista(ruta, id);
    // Si el usuario ya fue a otra pantalla mientras cargaba, esta se descarta.
    if (esta === navegacion) mostrar(vista, { foco });
  } catch (error) {
    if (esta === navegacion) mostrar(vistaError(error), { foco });
  }
}

async function crearVista(ruta, id) {
  if (ruta === 'caso' && id) return ficha(id);
  if (ruta === 'resultados') {
    const [indice, catalogo] = await Promise.all([cargarIndice(), cargarCausales()]);
    return vistaPanel({ progreso, indice, catalogo, alBorrar: () => { progreso.borrarResultados(); navegar({ foco: true }); } });
  }
  return vistaInicio({ indice: await cargarIndice(), progreso });
}

async function ficha(id) {
  const [caso, catalogo] = await Promise.all([cargarCaso(id), cargarCausales()]);
  const sesion = progreso.sesion(caso);
  return vistaFicha({
    caso,
    sesion,
    preferencias: progreso.preferencias,
    alContinuar: () => iniciarAudiencia(caso, catalogo, sesion),
    alEmpezar: ({ temporizador }) => {
      progreso.guardarPreferencias({ temporizador });
      if (sesion) progreso.archivar(sesion);
      const nueva = crearSesion(caso, { temporizador });
      progreso.guardarSesion(nueva);
      iniciarAudiencia(caso, catalogo, nueva);
    },
  });
}

function iniciarAudiencia(caso, catalogo, estado) {
  desmontar = montarAudiencia(app, {
    caso,
    catalogo,
    estado,
    evaluador: evaluadorPara(caso),
    alCambiar: (nuevo) => progreso.guardarSesion(nuevo),
    alTerminar: (final) => {
      progreso.archivar(final);
      mostrar(vistaFin({ caso, resumen: resumir(final.registros) }), { foco: true });
    },
  });
  avisarSiNoGuarda();
  globalThis.scrollTo({ top: 0 });
}

function evaluadorPara(caso) {
  if (!EVALUADOR_URL) return evaluadorLocal;
  return conRespaldo(
    crearEvaluadorLLM({ url: EVALUADOR_URL, casoId: caso.id }),
    evaluadorLocal,
    (error) => console.warn('Se usó el evaluador local.', error),
  );
}

function mostrar(vista, { foco }) {
  app.replaceChildren(vista);
  avisarSiNoGuarda();
  if (foco) {
    globalThis.scrollTo({ top: 0 });
    enfocar(app.querySelector('h1'));
  }
}

function avisarSiNoGuarda() {
  if (!progreso.persistente) {
    app.prepend(h('p', { class: 'aviso-general', role: 'status' }, 'Este navegador no permite guardar datos. Tu progreso se perderá al cerrar la página.'));
  }
}

function vistaError(error) {
  return h('div', { class: 'pagina' },
    h('h1', {}, 'No se pudo abrir esta pantalla'),
    h('p', {}, error.message),
    h('div', { class: 'acciones' },
      h('button', { type: 'button', class: 'boton principal', onclick: () => navegar({ foco: true }) }, 'Reintentar'),
      h('a', { class: 'boton', href: '#inicio' }, 'Ir a los casos')));
}

function marcarRuta(actual) {
  for (const enlace of document.querySelectorAll('[data-ruta]')) {
    if (enlace.dataset.ruta === actual) enlace.setAttribute('aria-current', 'page');
    else enlace.removeAttribute('aria-current');
  }
}
