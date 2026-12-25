import { h } from './dom.js';
import { NIVEL, PARTE, plural } from './textos.js';

/** Lista de casos. */
export function vistaInicio({ indice, progreso }) {
  const avances = progreso.avances();
  return h('div', { class: 'pagina' },
    h('h1', {}, 'Entrena tus objeciones'),
    h('p', { class: 'entrada' }, 'La contraparte pregunta. Tú decides si objetas, por qué causal y con qué fundamento. El juez resuelve.'),
    h('ul', { class: 'casos' }, indice.casos.map((caso) => h('li', {},
      h('a', { class: 'caso', href: `#caso/${caso.id}` },
        h('span', { class: 'caso-rol' }, `Tu rol: ${PARTE[caso.rol_usuario]}`),
        h('strong', { class: 'caso-titulo' }, caso.titulo),
        h('span', {}, caso.resumen),
        h('span', { class: 'caso-datos' },
          `${NIVEL[caso.nivel]} · ${plural(caso.turnos, 'pregunta')}`,
          caso.id in avances ? ` · En curso: ${avances[caso.id]} de ${caso.turnos}` : ''),
      )))),
    h('details', { class: 'reglas' },
      h('summary', {}, 'Cómo se puntúa'),
      h('table', {},
        h('caption', { class: 'oculto' }, 'Puntaje según la pregunta y la decisión'),
        h('tbody', {}, [
          ['Pregunta objetable: causal y fundamento correctos', '+15'],
          ['Causal correcta con fundamento débil', '+8'],
          ['Causal equivocada', '+3'],
          ['No objetar una pregunta objetable', '−10'],
          ['Pregunta válida: no objetar', '+10'],
          ['Objetar una pregunta válida', '−8'],
          ['Pase táctico bien justificado, si el turno lo admite', '+10'],
          ['Pase táctico con justificación débil', '+3'],
          ['Decidir a tiempo una objeción de +15, con temporizador', '+3'],
        ].map(([regla, puntos]) => h('tr', {}, h('th', { scope: 'row' }, regla), h('td', {}, puntos))))),
      h('p', {}, 'El pase táctico consiste en reconocer que la pregunta es objetable y dejarla pasar a propósito, porque la respuesta te conviene o no te perjudica. Si el turno no lo admite, vale lo mismo que no objetar.')),
  );
}
