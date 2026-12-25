# Entrenador de objeciones: juicio oral penal peruano

Aplicación web para practicar objeciones. La contraparte pregunta y tú decides si objetas, por qué causal y con qué fundamento. Incluye tres casos ficticios de diez preguntas, que en conjunto cubren las doce causales.

## Usarla en tu computadora

Requiere Node 20.6 o posterior. No hay nada que instalar.

```bash
npm start
```

Abre <http://localhost:8080>. Si haces doble clic en `index.html` no funcionará, porque el navegador bloquea los módulos abiertos como archivo.

Para ejecutar las pruebas:

```bash
npm test
```

## Publicarla en GitHub Pages

1. Sube esta carpeta a un repositorio de GitHub, con `index.html` en la raíz.
2. En el repositorio, entra a **Settings → Pages**.
3. En **Source** elige **Deploy from a branch**, la rama `main` y la carpeta `/ (root)`.

La aplicación usa rutas relativas, así que funciona en `https://usuario.github.io/repositorio/`. En el plan gratuito de GitHub, Pages exige que el repositorio sea público.

El progreso se guarda en el navegador de cada persona. Nada se envía a un servidor, salvo que conectes el LLM.

## Ampliarla

- [Añadir un caso](docs/anadir-casos.md)
- [Conectar un LLM como evaluador](docs/conectar-llm.md)

## Árbol de archivos

```text
objeciones-pe/
├── index.html                  página única
├── package.json                npm start, npm test, npm run evaluador; sin dependencias
├── css/estilos.css
├── data/
│   ├── causales.json           las 12 causales, su origen y su base por declarante
│   ├── indice.json             lista de casos que muestra la aplicación
│   └── casos/*.json            un archivo por caso
├── schemas/caso.schema.json    JSON Schema 2020-12 de un caso
├── src/
│   ├── main.js                 rutas y unión de los módulos
│   ├── config.js               dirección del evaluador con LLM; vacía = evaluador local
│   ├── datos/                  carga y validación de los JSON
│   ├── motor/                  puntaje, sesión y estadísticas; funciones puras
│   ├── evaluador/              contrato común, evaluador local y cliente del LLM
│   ├── almacen/progreso.js     localStorage
│   └── ui/                     pantallas
├── servidor/
│   ├── local.mjs               servidor estático para desarrollo
│   └── evaluador-llm.mjs       intermediario con el LLM; la clave vive aquí
├── docs/
└── tests/
```

`motor/`, `evaluador/` y `almacen/` no usan el DOM, así que se prueban con `node --test`.

## Cómo leer un turno

- `rol_usuario` está en el caso, no en el turno. Todas las preguntas las hace la contraparte.
- `declarante` es un id. La condición de acusado, testigo o perito está en `declarantes`.
- `causales_alternativas` puntúan igual que la principal, con un fundamento acorde a la causal elegida.
- `conceptos_clave`: el fundamento es válido si aparecen todos los conceptos obligatorios que corresponden a la causal elegida. En una pregunta válida, los conceptos explican por qué procede y se usan en la reescritura.
- `opciones_fundamento`: una opción sólida para otra causal cuenta como débil.
- `respuesta` se muestra si nadie objeta o si el juez rechaza la objeción.
- `base.tipo` separa la causal prevista en la ley de la que viene de la técnica de litigación. En cada norma, `relacion` indica si la regla es expresa, llega por remisión o solo sirve de apoyo.
- `base.verificar` reúne los puntos discutidos. La regla para escribir casos es que la causal principal no dependa solo de uno de ellos.

## Reglas del motor que conviene conocer

- **Causal errónea:** el juez resuelve «no ha lugar» y el declarante contesta. La corrección avisa que en una audiencia real podría rechazar la pregunta de oficio (arts. 170.6 y 376.3 CPP).
- **Pase táctico con justificación inválida:** suma +3, igual que una débil.
- **Temporizador:** a los 8 segundos exactos ya venció. Se registra «no objeta»: +10 si la pregunta era válida y -10 si era objetable.
- **Bonus:** solo se suma con el temporizador activo, a una objeción de +15.
- **Reescritura:** se exige tras cualquier resultado que no sea el máximo del turno. Hay que escribir algo, pero no hace falta que el evaluador lo dé por válido para avanzar.
- **Precisión:** hay dos medidas. `precision` cuenta los turnos sin ningún error; `precision_decision`, los turnos en que se distinguió bien la pregunta válida de la objetable.

## Límites del evaluador local

Busca los conceptos obligatorios por sus variantes y descarta las que el texto niega. No entiende el argumento: puede rechazar un buen fundamento escrito con otras palabras o aceptar uno mal razonado que use las correctas. Por eso cualquier calificación se puede marcar para revisión, sin que cambie el puntaje.

## Fuentes

Los artículos del CPP se parafrasean y se cotejaron con la [edición de El Peruano actualizada al 15/12/2026](https://diariooficial.elperuano.pe/Normas/obtenerDocumento?idNorma=70003): arts. 88, 166, 170, 178, 181, 376 y 378. El art. 170.6 rige con el texto de la Ley 30076.

Los arts. 111, 188, 189 y 387 del Código Penal solo se citan como calificación de los casos; su texto no se cotejó con una fuente oficial.
