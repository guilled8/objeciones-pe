# Añadir un caso

1. Copia uno de los archivos de `data/casos/` y ponle un nombre como `caso-04-nombre-corto.json`.
2. Cambia `id` para que sea igual al nombre del archivo, sin `.json`.
3. Escribe el contenido. `rol_usuario` es la parte que juega la persona; todas las preguntas las hace la otra.
4. Agrega el caso a `data/indice.json` con `id`, `titulo`, `resumen`, `nivel`, `rol_usuario` y `turnos` (cantidad de preguntas).
5. Ejecuta las pruebas. Validan todos los casos de la carpeta y señalan el turno y el campo que falla.

```bash
npm test
```

No hay que tocar el código.

## Lo que comprueban las pruebas

- La estructura y los tipos de cada campo (`schemas/caso.schema.json`).
- Entre 8 y 10 turnos, con 30 a 40 % de preguntas válidas y sin alternancia estricta.
- Que `tipo_examen` corresponda a quién ofreció al testigo o perito: si pregunta la parte que lo ofreció es `directo`; si pregunta la otra, `contrainterrogatorio`.
- Que las referencias a declarantes, causales y fragmentos existan.
- Que cada causal aceptada tenga al menos un concepto obligatorio y una opción sólida.
- Que el fundamento modelo sea «válido» para el evaluador local.
- Que el índice coincida con los archivos.

## Lo que debes cuidar tú

Las pruebas no saben Derecho. Antes de publicar un caso, revisa:

- **Las citas.** Coteja cada artículo con el texto vigente. En `contenido` parafrasea; no pongas entre comillas un texto que no hayas copiado de la fuente.
- **El tipo de base.** Usa `legal_expresa` solo si el Código nombra la causal para ese declarante. Si viene de la doctrina o la práctica, usa `tecnica_litigacion` o `mixta`.
- **Lo discutido.** Anótalo en `verificar`, empezando con `[VERIFICAR]`. La causal principal no debe depender solo de un punto discutido. El ejemplo más claro es la pregunta sugestiva al acusado en el contrainterrogatorio.
- **El contexto.** No debe adelantar la solución.
- **Los nombres.** Personas y lugares ficticios.

## Conceptos clave

El evaluador local da por válido un fundamento cuando encuentra todos los conceptos obligatorios de la causal elegida.

```json
{
  "id": "examen-directo",
  "etiqueta": "Se trata de un examen directo",
  "obligatorio": true,
  "causales": ["sugestiva"],
  "variantes": ["examen directo", "su propio testigo", "interrogatorio directo"]
}
```

- `variantes` va en minúsculas y sin tildes. La ñ se conserva.
- Las palabras de más de tres letras coinciden por su comienzo: `especul` encuentra «especular» y «especulación».
- Una variante demasiado corta o genérica acepta fundamentos malos. Es mejor una frase específica.
- Las coincidencias negadas no cuentan: «no es examen directo» no activa el concepto.
- `causales` es opcional. Sirve para que un concepto se exija solo con ciertas causales.

Escribe tres o cuatro fundamentos con palabras distintas, incluido uno malo, y juega el caso para ver cómo los califica.
