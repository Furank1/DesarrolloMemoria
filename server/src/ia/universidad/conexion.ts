import { config } from "../../config.js";
import { Tunel } from "./tunel.js";

/**
 * El túnel del modelo de la universidad, uno por proceso. Lo abre el arranque
 * del servidor (index.ts) y no crearApp(), para que las pruebas no intenten
 * conectarse a ningún equipo real.
 */
let tunel: Tunel | null = null;

export async function iniciarConexionUniversidad(): Promise<void> {
  const ssh = config.universidad?.ssh;
  if (!ssh || tunel) return;
  tunel = new Tunel({ ...ssh, registrar: (m) => console.log(m) });
  await tunel.iniciar();
}

export async function detenerConexionUniversidad(): Promise<void> {
  await tunel?.detener();
  tunel = null;
}

/** Puerto local del túnel mientras está conectado; null si no hay túnel o está caído. */
export function puertoTunel(): number | null {
  return tunel?.puertoLocal ?? null;
}
