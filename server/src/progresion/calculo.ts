import { Dificultad } from "@der/shared";

/*
 * HU-16. Regla de desbloqueo, sin base de datos para poder probarla sola.
 * Recorre los niveles con ejercicios de menor a mayor dificultad: el primero
 * está siempre desbloqueado y cada uno de los siguientes se desbloquea cuando
 * el anterior está desbloqueado y completo. Un nivel ya registrado como
 * desbloqueado lo sigue estando aunque la regla hoy diga otra cosa.
 */

export interface EjercicioACalcular {
  id: number;
  nivel: Dificultad;
  completado: boolean;
}

export interface NivelCalculado<T extends EjercicioACalcular> {
  nivel: Dificultad;
  desbloqueado: boolean;
  faltan: number;
  ejercicios: T[];
}

export interface Calculo<T extends EjercicioACalcular> {
  /** Solo los niveles con ejercicios, en orden creciente. */
  niveles: NivelCalculado<T>[];
  /** Niveles que la regla desbloquea y aún no estaban registrados: hay que registrarlos. */
  nuevos: Dificultad[];
}

export function calcularNiveles<T extends EjercicioACalcular>(ruta: T[], registrados: ReadonlySet<Dificultad>): Calculo<T> {
  const niveles: NivelCalculado<T>[] = [];
  const nuevos: Dificultad[] = [];
  let habilitado = true;
  for (const nivel of Dificultad.options) {
    const ejercicios = ruta.filter((e) => e.nivel === nivel);
    if (!ejercicios.length) continue;
    if (habilitado && !registrados.has(nivel)) nuevos.push(nivel);
    const desbloqueado: boolean = habilitado || registrados.has(nivel);
    const faltan = ejercicios.filter((e) => !e.completado).length;
    niveles.push({ nivel, desbloqueado, faltan, ejercicios });
    habilitado = desbloqueado && faltan === 0;
  }
  return { niveles, nuevos };
}
