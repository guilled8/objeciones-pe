// Servidor estático para desarrollo. Uso: npm start   (PUERTO=3000 npm start para otro puerto)

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export function crearServidorLocal(raiz = RAIZ) {
  return createServer(async (peticion, respuesta) => {
    const responder = (codigo, contenido, tipo = 'text/plain; charset=utf-8') => {
      respuesta.writeHead(codigo, { 'content-type': tipo, 'cache-control': 'no-cache' });
      respuesta.end(contenido);
    };
    let archivo;
    try {
      const ruta = decodeURIComponent(new URL(peticion.url, 'http://localhost').pathname);
      archivo = rutaPermitida(raiz, ruta === '/' ? '/index.html' : ruta);
    } catch {
      responder(400, 'Dirección no válida');
      return;
    }
    if (!archivo) {
      responder(404, 'No encontrado');
      return;
    }
    try {
      responder(200, await readFile(archivo), TIPOS[extname(archivo)]);
    } catch {
      responder(404, 'No encontrado');
    }
  });
}

/** Solo sirve tipos conocidos, dentro de la carpeta del proyecto y sin archivos ocultos como .env. */
function rutaPermitida(raiz, ruta) {
  if (ruta.includes('\0') || ruta.split(/[/\\]/).some((parte) => parte.startsWith('.'))) return null;
  if (!(extname(ruta) in TIPOS)) return null;
  const base = resolve(raiz);
  const archivo = join(base, ruta);
  return archivo.startsWith(base + sep) ? archivo : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const puerto = Number(process.env.PUERTO ?? 8080);
  crearServidorLocal()
    .on('error', (error) => {
      console.error(error.code === 'EADDRINUSE' ? `El puerto ${puerto} está ocupado. Prueba: PUERTO=3000 npm start` : error.message);
      process.exitCode = 1;
    })
    .listen(puerto, '127.0.0.1', () => console.log(`Abre http://localhost:${puerto}`));
}
