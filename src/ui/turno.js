// Audiencia: muestra el turno actual y lleva la sesión de una fase a otra.

import {
  SEGUNDOS_PARA_DECIDIR, avanzar, decidir, fundamentar, justificar, marcarRevision, quitarRevision,
  reescribir, registroActual, turnoActual,
} from '../motor/sesion.js';
import { barajar, enfocar, h } from './dom.js';
import { contenidoExpediente } from './expediente.js';
import { vistaResultado } from './retroalimentacion.js';
import { CONTRAPARTE, EXAMEN, PARTE_ARTICULO, conSigno, descripcionDeclarante } from './textos.js';

/**
 * Monta la audiencia en un contenedor y devuelve una función que la desmonta.
 * `alCambiar(estado)` se llama en cada paso; `alTerminar(estado)`, al acabar el último turno.
 */
export function montarAudiencia(contenedor, { caso, catalogo, estado: inicial, evaluador, alCambiar, alTerminar }) {
  let estado = inicial;
  let detenerReloj = () => {};
  let activa = true;
  const causales = new Map(catalogo.causales.map((c) => [c.codigo, c]));
  const nombreCausal = (codigo) => causales.get(codigo)?.nombre ?? codigo;

  const marcador = h('div', { class: 'marcador' });
  const escena = h('div', { class: 'escena' });
  const paso = h('div', { class: 'paso' });
  const expediente = h('aside', { class: 'expediente', id: 'expediente', 'aria-label': 'Expediente' }, contenidoExpediente(caso));
  const botonExpediente = h('button', {
    type: 'button', class: 'boton ver-expediente', 'aria-controls': 'expediente', 'aria-expanded': 'false', onclick: alternarExpediente,
  }, 'Ver expediente');
  const vista = h('div', { class: 'audiencia' }, expediente,
    h('div', { class: 'sala' }, marcador, botonExpediente, escena, paso));
  contenedor.replaceChildren(vista);
  pintar({ foco: true });

  return () => { activa = false; detenerReloj(); };

  function alternarExpediente() {
    const abierto = vista.classList.toggle('expediente-abierto');
    botonExpediente.setAttribute('aria-expanded', String(abierto));
    botonExpediente.textContent = abierto ? 'Ocultar expediente' : 'Ver expediente';
  }

  function cambiar(nuevo, opciones) {
    if (!activa) return;
    estado = nuevo;
    alCambiar(estado);
    pintar(opciones);
  }

  function pintar({ foco = false } = {}) {
    detenerReloj();
    detenerReloj = () => {};
    const turno = turnoActual(estado, caso);
    pintarMarcador();
    if (estado.fase === 'decision') pasoDecision(turno);
    else {
      pintarEscena(turno, { revelada: true });
      if (estado.fase === 'fundamento') pasoCausal(turno);
      else if (estado.fase === 'justificacion') pasoPase(turno);
      else pasoResultado(turno);
    }
    if (foco) enfocar(paso.querySelector('h2') ?? escena.querySelector('h1'));
  }

  function pintarMarcador() {
    const puntaje = estado.registros.reduce((suma, r) => suma + r.puntos, 0);
    const numero = estado.indice + 1;
    marcador.replaceChildren(
      h('p', {}, h('a', { href: `#caso/${caso.id}`, onclick: alSalir }, caso.titulo)),
      h('p', {}, `Pregunta ${numero} de ${caso.turnos.length}`),
      h('p', {}, 'Puntaje ', h('strong', {}, String(puntaje).replace('-', '−'))),
      h('progress', { max: caso.turnos.length, value: estado.registros.length, 'aria-label': 'Avance del caso' }),
    );
  }

  function alSalir(evento) {
    // El enlace apunta a la misma ruta, así que se fuerza la recarga de la ficha.
    evento.preventDefault();
    globalThis.dispatchEvent(new HashChangeEvent('hashchange'));
  }

  function pintarEscena(turno, { revelada }) {
    const declarante = caso.declarantes.find((d) => d.id === turno.declarante);
    escena.replaceChildren(
      h('p', { class: 'tipo-examen' }, EXAMEN[turno.tipo_examen]),
      h('h1', { class: 'declarante' }, declarante.nombre),
      h('p', { class: 'declarante-datos' }, `${mayuscula(descripcionDeclarante(declarante))}. ${declarante.descripcion}`),
      h('p', { class: 'contexto' }, turno.contexto),
      revelada && h('figure', { class: 'pregunta' },
        h('figcaption', {}, `Pregunta ${PARTE_ARTICULO[CONTRAPARTE[caso.rol_usuario]]}`),
        h('blockquote', {}, turno.pregunta)),
    );
  }

  // --- Decisión ---------------------------------------------------------------

  function pasoDecision(turno) {
    const conReloj = estado.temporizador;
    pintarEscena(turno, { revelada: !conReloj });
    if (!conReloj) {
      mostrarBotones(() => null);
      return;
    }
    paso.replaceChildren(
      h('h2', {}, 'La contraparte va a preguntar'),
      h('p', {}, `Cuando la escuches tendrás ${SEGUNDOS_PARA_DECIDIR} segundos para decidir.`),
      h('div', { class: 'acciones' }, h('button', {
        type: 'button',
        class: 'boton principal',
        onclick: () => {
          pintarEscena(turno, { revelada: true });
          iniciarReloj();
        },
      }, 'Escuchar la pregunta')));
  }

  function iniciarReloj() {
    const inicio = performance.now();
    const segundos = () => (performance.now() - inicio) / 1000;
    const numero = h('strong', {}, String(SEGUNDOS_PARA_DECIDIR));
    const barra = h('progress', { max: SEGUNDOS_PARA_DECIDIR, value: SEGUNDOS_PARA_DECIDIR, 'aria-hidden': 'true' });
    const intervalo = setInterval(() => {
      const quedan = SEGUNDOS_PARA_DECIDIR - segundos();
      if (quedan <= 0) {
        registrarDecision(null, SEGUNDOS_PARA_DECIDIR);
        return;
      }
      numero.textContent = String(Math.ceil(quedan));
      barra.value = quedan;
    }, 100);
    detenerReloj = () => clearInterval(intervalo);
    mostrarBotones(segundos, h('div', { class: 'reloj', role: 'timer' }, h('p', {}, 'Quedan ', numero, ' s'), barra));
    enfocar(paso.querySelector('h2'));
  }

  function mostrarBotones(segundos, reloj = null) {
    const boton = (decision, texto, clase = 'boton') => h('button', {
      type: 'button', class: clase, onclick: () => registrarDecision(decision, segundos()),
    }, texto);
    paso.replaceChildren(
      h('h2', {}, '¿Qué haces?'),
      reloj ?? '',
      h('div', { class: 'acciones decision' },
        boton('objetar', 'Objetar', 'boton principal'),
        boton('no_objetar', 'No objetar'),
        boton('pase_tactico', 'Pase táctico')),
      h('p', { class: 'nota' }, 'Pase táctico: la pregunta es objetable, pero la dejas pasar a propósito.'));
  }

  function registrarDecision(decision, segundos) {
    cambiar(decidir(estado, caso, { decision, segundos }), { foco: true });
  }

  // --- Causal y fundamento ----------------------------------------------------

  function pasoCausal(turno) {
    const definicion = h('p', { class: 'definicion', 'aria-live': 'polite' }, 'Elige una causal para ver su definición.');
    const continuar = h('button', { type: 'submit', class: 'boton principal', disabled: true }, 'Continuar');
    let elegida = null;
    paso.replaceChildren(h('form', {
      onsubmit: (evento) => { evento.preventDefault(); pasoFundamento(turno, elegida); },
    },
    h('h2', {}, 'Objeción. ¿Por qué causal?'),
    h('fieldset', { class: 'causales' },
      h('legend', { class: 'oculto' }, 'Causal'),
      catalogo.causales.map((causal) => h('label', { class: 'opcion' },
        h('input', {
          type: 'radio',
          name: 'causal',
          value: causal.codigo,
          onchange: () => {
            elegida = causal.codigo;
            definicion.textContent = causal.definicion;
            continuar.disabled = false;
          },
        }),
        h('span', {}, causal.nombre)))),
    definicion,
    h('div', { class: 'acciones' }, continuar)));
  }

  function pasoFundamento(turno, causal) {
    formularioRespuesta({
      titulo: 'Fundamenta tu objeción',
      ayuda: `Causal: ${nombreCausal(causal)}. Explica al juez, en una o dos frases, por qué la pregunta tiene ese defecto.`,
      opciones: turno.opciones_fundamento,
      enviar: (respuesta) => fundamentar(estado, caso, { causal, respuesta }, evaluador),
    });
    enfocar(paso.querySelector('h2'));
  }

  function pasoPase(turno) {
    formularioRespuesta({
      titulo: 'Justifica el pase táctico',
      ayuda: 'Explica por qué te conviene dejar pasar esta pregunta.',
      opciones: turno.pase_tactico.opciones,
      enviar: (respuesta) => justificar(estado, caso, { respuesta }, evaluador),
    });
  }

  function formularioRespuesta({ titulo, ayuda, opciones, enviar }) {
    const area = h('textarea', { id: 'fundamento', rows: 4, maxlength: 1000, 'aria-describedby': 'ayuda-fundamento' });
    const aviso = h('p', { class: 'aviso', role: 'alert' });
    const boton = h('button', { type: 'submit', class: 'boton principal' }, 'Presentar al juez');
    const bloqueTexto = h('div', {}, h('label', { for: 'fundamento', class: 'oculto' }, titulo), area);
    const bloqueOpciones = h('fieldset', { class: 'fundamentos', hidden: true },
      h('legend', { class: 'oculto' }, 'Opciones de fundamento'),
      barajar(opciones).map((o) => h('label', { class: 'opcion' },
        h('input', { type: 'radio', name: 'opcion', value: o.id }), h('span', {}, o.texto))));
    const modo = (valor, texto, marcado) => h('label', { class: 'modo' },
      h('input', {
        type: 'radio',
        name: 'modo',
        value: valor,
        checked: marcado,
        onchange: () => {
          bloqueTexto.hidden = valor !== 'texto';
          bloqueOpciones.hidden = valor !== 'opcion';
          aviso.textContent = '';
        },
      }), h('span', {}, texto));
    const formulario = h('form', {
      onsubmit: async (evento) => {
        evento.preventDefault();
        const datos = new FormData(formulario);
        const respuesta = datos.get('modo') === 'opcion'
          ? { tipo: 'opcion', id: datos.get('opcion') ?? '' }
          : { tipo: 'texto', texto: area.value };
        await conEspera(boton, aviso, async () => cambiar(await enviar(respuesta), { foco: true }));
      },
    },
    h('h2', {}, titulo),
    h('p', { id: 'ayuda-fundamento' }, ayuda),
    h('div', { class: 'modos', role: 'radiogroup', 'aria-label': 'Forma de responder' },
      modo('texto', 'Escribirlo', true), modo('opcion', 'Elegir una opción', false)),
    bloqueTexto, bloqueOpciones, aviso,
    h('div', { class: 'acciones' }, boton));
    paso.replaceChildren(formulario);
  }

  // --- Resultado --------------------------------------------------------------

  function pasoResultado(turno) {
    const registro = registroActual(estado);
    const ultimo = estado.indice + 1 === caso.turnos.length;
    paso.replaceChildren(vistaResultado({
      caso,
      turno,
      registro,
      nombreCausal,
      textoSiguiente: ultimo ? 'Ver resultado del caso' : 'Siguiente pregunta',
      alReescribir: async (texto, boton, aviso) => conEspera(boton, aviso, async () => {
        cambiar(await reescribir(estado, caso, texto, evaluador));
        enfocar(paso.querySelector('.reescritura h3'));
      }),
      alRevisar: (motivo) => {
        cambiar(motivo === null ? quitarRevision(estado, turno.id) : marcarRevision(estado, turno.id, motivo));
        enfocar(paso.querySelector('.revision summary'));
      },
      alAvanzar: () => {
        const nuevo = avanzar(estado, caso);
        if (nuevo.fase === 'fin') {
          activa = false;
          alTerminar(nuevo);
          return;
        }
        cambiar(nuevo, { foco: true });
        globalThis.scrollTo({ top: 0 });
      },
    }));
  }

  async function conEspera(boton, aviso, accion) {
    const texto = boton.textContent;
    aviso.textContent = '';
    boton.disabled = true;
    boton.textContent = 'Evaluando…';
    try {
      await accion();
    } catch (error) {
      aviso.textContent = error.message;
    } finally {
      boton.disabled = false;
      boton.textContent = texto;
    }
  }
}

/** Resumen al terminar un caso. */
export function vistaFin({ caso, resumen }) {
  return h('div', { class: 'pagina' },
    h('h1', {}, 'Caso terminado'),
    h('p', { class: 'entrada' }, caso.titulo),
    h('dl', { class: 'cifras' },
      cifra('Puntaje', conSigno(resumen.puntaje)),
      cifra('Turnos sin error', `${Math.round(resumen.precision * resumen.turnos)} de ${resumen.turnos}`),
      cifra('Objeciones indebidas', resumen.falsos_positivos),
      cifra('Objeciones omitidas', resumen.falsos_negativos)),
    h('div', { class: 'acciones' },
      h('a', { class: 'boton principal', href: '#resultados' }, 'Ver todos mis resultados'),
      h('a', { class: 'boton', href: '#inicio' }, 'Elegir otro caso')));
}

const cifra = (nombre, valor) => h('div', {}, h('dt', {}, nombre), h('dd', {}, String(valor)));
const mayuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
