# Conectar un LLM como evaluador

La aplicación funciona sin esto. El LLM solo califica los fundamentos escritos por la persona; las opciones y el puntaje los sigue resolviendo el motor.

```text
navegador  ──ids del turno y texto──▶  tu servidor  ──con la clave──▶  API de Claude
```

La clave está solo en el servidor. Nunca la pongas en `src/config.js` ni en ningún archivo de la página: todo lo que carga el navegador es público.

## Probarlo en tu computadora

1. Crea una clave en la [consola de Claude](https://platform.claude.com/). El uso de la API se paga aparte.
2. Crea un archivo `.env` en la raíz del proyecto. Está en `.gitignore`, así que no se sube a GitHub.

   ```text
   ANTHROPIC_API_KEY=tu-clave
   ```

3. En `src/config.js`, escribe la dirección del servidor:

   ```js
   export const EVALUADOR_URL = 'http://localhost:8787/evaluar';
   ```

4. Inicia el evaluador y, en otra terminal, la aplicación:

   ```bash
   npm run evaluador
   ```

   ```bash
   npm start
   ```

En la corrección, bajo tu fundamento, dirá «Evaluación con inteligencia artificial». Si el servidor falla o tarda más de 30 segundos, responde el evaluador local y la partida continúa.

## Variables del servidor

| Variable | Uso | Si falta |
|---|---|---|
| `ANTHROPIC_API_KEY` | Clave de la API | El servidor no arranca |
| `EVALUADOR_MODELO` | Modelo que evalúa | `claude-opus-5-6` |
| `ORIGENES_PERMITIDOS` | Sitios que pueden llamarlo, separados por comas | `http://localhost:8080` y `http://127.0.0.1:8080` |
| `PUERTO_EVALUADOR` | Puerto | `8787` |
| `HOST` | Interfaz de red | `127.0.0.1` |

## Publicarlo

GitHub Pages solo sirve archivos, así que el evaluador necesita un alojamiento que ejecute Node y ofrezca HTTPS.

1. Sube allí el proyecto completo: el servidor lee los casos de `data/`.
2. Define `ANTHROPIC_API_KEY` como variable secreta del alojamiento, `HOST=0.0.0.0` y `PUERTO_EVALUADOR` con el puerto que te asignen.
3. Define `ORIGENES_PERMITIDOS=https://usuario.github.io`, sin la ruta del repositorio.
4. Inícialo con este comando:

   ```bash
   node servidor/evaluador-llm.mjs
   ```

5. Cambia `EVALUADOR_URL` por la dirección pública, terminada en `/evaluar`.

Antes de abrirlo a otras personas, ten en cuenta:

- **El origen permitido no es una contraseña.** Impide que otra página web use tu servidor desde un navegador, pero un programa puede falsificarlo y gastar tu saldo. Pon un límite de gasto en la consola y, si el uso será amplio, añade inicio de sesión.
- **El límite de 20 evaluaciones por minuto es por dirección IP y vive en memoria.** Detrás de un proxy todas las personas pueden compartir la misma IP; en ese caso usa el límite de tu alojamiento.
- **Privacidad.** El texto que escribe la persona se envía a tu servidor y a la API. El modelo predeterminado exige una retención de datos de 30 días. Avísalo a quienes la usen y pide que no escriban datos de casos reales.
- **Respaldo de modelo.** La petición tiene activado `fallbacks`: si el modelo se niega a responder por seguridad, la API lo intenta con otro. Para desactivarlo, quita `fallbacks` y la cabecera `anthropic-beta` en `servidor/evaluador-llm.mjs`.

## Usar otro proveedor

Cambia la función `evaluar` de `servidor/evaluador-llm.mjs`, o escribe otro servidor que respete este intercambio:

```json
{ "caso_id": "caso-01-paradero-los-cedros", "turno_id": "t04", "proposito": "fundamento", "causal": "sugestiva", "texto": "…" }
```

`proposito` puede ser `fundamento` o `pase`. La respuesta es:

```json
{ "calidad": "valido", "presentes": ["Etiqueta del concepto"], "faltantes": [], "comentario": "…" }
```

`calidad` puede ser `valido`, `debil` o `invalido`. El contrato completo está en `src/evaluador/evaluador.js`.
