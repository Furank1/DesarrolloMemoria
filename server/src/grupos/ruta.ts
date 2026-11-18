import { Dificultad, huecoAlAgregar, huecoEnRuta, mensajeHueco, type NivelRuta } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";

/*
 * HU-15. Ruta de ejercicios de un grupo. El nivel de cada ejercicio es su
 * dificultad, que se lee del ejercicio; la columna grupo_ejercicio.nivel se
 * mantiene sincronizada, pero nada se calcula con ella. El orden vale dentro
 * de cada nivel.
 */

interface FilaRuta {
  id: number;
  titulo: string;
  nivel: Dificultad;
  soluciones: number;
}

function existeGrupo(grupoId: number): void {
  if (!db().prepare("SELECT 1 FROM grupo WHERE id = ?").get(grupoId)) throw new ErrorHttp(404, "No existe un grupo con ese identificador.");
}

/** Ejercicios de la ruta en los tres niveles, en orden creciente. */
export function rutaDe(grupoId: number): NivelRuta[] {
  const filas = db()
    .prepare(
      `SELECT e.id, e.titulo, e.dificultad AS nivel,
              (SELECT COUNT(*) FROM diagrama d JOIN pertenencia p ON p.usuario_id = d.usuario_id AND p.grupo_id = ge.grupo_id
               WHERE d.ejercicio_id = e.id) AS soluciones
       FROM grupo_ejercicio ge JOIN ejercicio e ON e.id = ge.ejercicio_id
       WHERE ge.grupo_id = ?
       ORDER BY ge.orden, e.titulo COLLATE NOCASE, e.id`,
    )
    .all(grupoId) as FilaRuta[];
  return Dificultad.options.map((nivel) => ({ nivel, ejercicios: filas.filter((f) => f.nivel === nivel) }));
}

function cantidades(grupoId: number): Record<Dificultad, number> {
  const conteo = { basico: 0, intermedio: 0, avanzado: 0 };
  const filas = db()
    .prepare(
      `SELECT e.dificultad AS nivel, COUNT(*) AS n FROM grupo_ejercicio ge JOIN ejercicio e ON e.id = ge.ejercicio_id
       WHERE ge.grupo_id = ? GROUP BY e.dificultad`,
    )
    .all(grupoId) as { nivel: Dificultad; n: number }[];
  for (const f of filas) conteo[f.nivel] = f.n;
  return conteo;
}

/** Rechaza un cambio de la ruta que dejaría un nivel vacío entre otros dos. */
function exigirSinHueco(conteo: Record<Dificultad, number>): void {
  const hueco = huecoEnRuta(conteo);
  if (hueco) throw new ErrorHttp(409, mensajeHueco(hueco));
}

function siguienteOrden(grupoId: number, nivel: Dificultad): number {
  const { maximo } = db()
    .prepare(
      `SELECT MAX(ge.orden) AS maximo FROM grupo_ejercicio ge JOIN ejercicio e ON e.id = ge.ejercicio_id
       WHERE ge.grupo_id = ? AND e.dificultad = ?`,
    )
    .get(grupoId, nivel) as { maximo: number | null };
  return (maximo ?? -1) + 1;
}

/**
 * HU-15. Asigna ejercicios publicados, uno o varios de una vez, al final de su
 * nivel y en el orden de la lista. La regla del hueco se revisa sobre la ruta
 * que resulta del lote completo; entran todos o ninguno. Un ejercicio puede
 * estar en varios grupos.
 */
export function asignarEjercicios(grupoId: number, ejercicioIds: number[]): void {
  existeGrupo(grupoId);
  const buscar = db().prepare("SELECT titulo, dificultad, estado FROM ejercicio WHERE id = ?");
  const asignado = db().prepare("SELECT 1 FROM grupo_ejercicio WHERE grupo_id = ? AND ejercicio_id = ?");
  const niveles = ejercicioIds.map((ejercicioId) => {
    const ejercicio = buscar.get(ejercicioId) as { titulo: string; dificultad: Dificultad | null; estado: string } | undefined;
    if (!ejercicio) throw new ErrorHttp(404, "No existe un ejercicio con ese identificador.");
    if (ejercicio.estado !== "publicado" || !ejercicio.dificultad) {
      throw new ErrorHttp(400, `«${ejercicio.titulo}» no está publicado. Solo se asignan ejercicios publicados.`);
    }
    if (asignado.get(grupoId, ejercicioId)) throw new ErrorHttp(409, `«${ejercicio.titulo}» ya está en la ruta de este grupo.`);
    return ejercicio.dificultad;
  });
  const hueco = huecoAlAgregar(cantidades(grupoId), niveles);
  if (hueco) throw new ErrorHttp(409, mensajeHueco(hueco));
  const insertar = db().prepare("INSERT INTO grupo_ejercicio (grupo_id, ejercicio_id, nivel, orden) VALUES (?, ?, ?, ?)");
  db().transaction(() => {
    ejercicioIds.forEach((ejercicioId, i) => insertar.run(grupoId, ejercicioId, niveles[i], siguienteOrden(grupoId, niveles[i]!)));
  })();
}

/**
 * HU-15. Quita un ejercicio de la ruta. Las soluciones de los estudiantes se
 * conservan; la advertencia previa la muestra el cliente con `soluciones`.
 */
export function quitarEjercicio(grupoId: number, ejercicioId: number): void {
  existeGrupo(grupoId);
  const fila = db()
    .prepare(
      `SELECT e.dificultad AS nivel FROM grupo_ejercicio ge JOIN ejercicio e ON e.id = ge.ejercicio_id
       WHERE ge.grupo_id = ? AND ge.ejercicio_id = ?`,
    )
    .get(grupoId, ejercicioId) as { nivel: Dificultad } | undefined;
  if (!fila) throw new ErrorHttp(404, "Ese ejercicio no está en la ruta de este grupo.");
  const conteo = cantidades(grupoId);
  exigirSinHueco({ ...conteo, [fila.nivel]: conteo[fila.nivel] - 1 });
  db().prepare("DELETE FROM grupo_ejercicio WHERE grupo_id = ? AND ejercicio_id = ?").run(grupoId, ejercicioId);
}

/** HU-15. Reordena un nivel. La lista debe traer exactamente los ejercicios que ese nivel ya tiene. */
export function reordenarNivel(grupoId: number, nivel: Dificultad, ids: number[]): void {
  existeGrupo(grupoId);
  const actuales = rutaDe(grupoId).find((n) => n.nivel === nivel)!.ejercicios.map((e) => e.id);
  const mismos = ids.length === actuales.length && new Set(ids).size === ids.length && ids.every((id) => actuales.includes(id));
  if (!mismos) throw new ErrorHttp(400, "El nuevo orden debe incluir exactamente los ejercicios de ese nivel.");
  const actualizar = db().prepare("UPDATE grupo_ejercicio SET orden = ? WHERE grupo_id = ? AND ejercicio_id = ?");
  db().transaction(() => ids.forEach((id, orden) => actualizar.run(orden, grupoId, id)))();
}

/** Grupos que tienen el ejercicio en su ruta, por nombre. */
export function gruposConEjercicio(ejercicioId: number): { id: number; nombre: string }[] {
  return db()
    .prepare(
      `SELECT g.id, g.nombre FROM grupo_ejercicio ge JOIN grupo g ON g.id = ge.grupo_id
       WHERE ge.ejercicio_id = ? ORDER BY g.nombre COLLATE NOCASE`,
    )
    .all(ejercicioId) as { id: number; nombre: string }[];
}

/**
 * HU-15. Antes de cambiar la dificultad de un ejercicio que está en rutas:
 * comprueba que en ningún grupo deje un hueco. Devuelve la función que, ya
 * guardada la nueva dificultad, lo lleva al final de su nuevo nivel.
 */
export function prepararCambioDeNivel(ejercicioId: number, de: Dificultad, a: Dificultad): () => void {
  const grupos = gruposConEjercicio(ejercicioId);
  for (const g of grupos) {
    const conteo = cantidades(g.id);
    const hueco = huecoEnRuta({ ...conteo, [de]: conteo[de] - 1, [a]: conteo[a] + 1 });
    if (hueco) {
      throw new ErrorHttp(409, `${mensajeHueco(hueco)} Cambiar la dificultad lo dejaría así en la ruta de «${g.nombre}».`, { dificultad: mensajeHueco(hueco) });
    }
  }
  return () => {
    const mover = db().prepare("UPDATE grupo_ejercicio SET nivel = ?, orden = ? WHERE grupo_id = ? AND ejercicio_id = ?");
    // Al final del nivel nuevo; el MAX no lo cuenta a él, que ya tiene la dificultad nueva.
    for (const g of grupos) {
      const { maximo } = db()
        .prepare(
          `SELECT MAX(ge.orden) AS maximo FROM grupo_ejercicio ge JOIN ejercicio e ON e.id = ge.ejercicio_id
           WHERE ge.grupo_id = ? AND e.dificultad = ? AND ge.ejercicio_id <> ?`,
        )
        .get(g.id, a, ejercicioId) as { maximo: number | null };
      mover.run(a, (maximo ?? -1) + 1, g.id, ejercicioId);
    }
  };
}
