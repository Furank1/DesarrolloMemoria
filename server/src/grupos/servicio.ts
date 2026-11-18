import type { GrupoDetalle, GrupoEntrada, GrupoResumen, Integrante } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { rutaDe } from "./ruta.js";

const COLUMNAS = `g.id, g.nombre, COALESCE(g.descripcion, '') AS descripcion, g.creado_en AS creadoEn,
  (SELECT COUNT(*) FROM pertenencia p WHERE p.grupo_id = g.id) AS integrantes,
  (SELECT COUNT(*) FROM grupo_ejercicio ge WHERE ge.grupo_id = g.id) AS ejercicios`;

function resumen(id: number): GrupoResumen {
  const g = db().prepare(`SELECT ${COLUMNAS} FROM grupo g WHERE g.id = ?`).get(id) as GrupoResumen | undefined;
  if (!g) throw new ErrorHttp(404, "No existe un grupo con ese identificador.");
  return g;
}

/** HU-14. Todos los grupos, por nombre. */
export function listarGrupos(): GrupoResumen[] {
  return db().prepare(`SELECT ${COLUMNAS} FROM grupo g ORDER BY g.nombre COLLATE NOCASE, g.id`).all() as GrupoResumen[];
}

/** HU-14 y HU-15. Grupo con sus integrantes, por nombre, y su ruta. */
export function obtenerGrupo(id: number): GrupoDetalle {
  const { integrantes: _cantidad, ...g } = resumen(id);
  const integrantes = db()
    .prepare(
      `SELECT u.id, u.nombre, u.correo, p.agregado_en AS agregadoEn
       FROM pertenencia p JOIN usuario u ON u.id = p.usuario_id
       WHERE p.grupo_id = ? ORDER BY u.nombre COLLATE NOCASE`,
    )
    .all(id) as Integrante[];
  return { ...g, integrantes, ruta: rutaDe(id) };
}

/** HU-14. */
export function crearGrupo(datos: GrupoEntrada): GrupoResumen {
  const id = Number(db().prepare("INSERT INTO grupo (nombre, descripcion) VALUES (?, ?)").run(datos.nombre, datos.descripcion ?? "").lastInsertRowid);
  return resumen(id);
}

/** HU-14. Editar el nombre y la descripción. */
export function actualizarGrupo(id: number, datos: GrupoEntrada): GrupoResumen {
  resumen(id);
  db().prepare("UPDATE grupo SET nombre = ?, descripcion = ? WHERE id = ?").run(datos.nombre, datos.descripcion ?? "", id);
  return resumen(id);
}

/**
 * HU-14. Elimina el grupo con sus pertenencias y su ruta. Las soluciones de
 * los estudiantes no dependen del grupo, así que se conservan.
 */
export function eliminarGrupo(id: number): void {
  resumen(id);
  db().prepare("DELETE FROM grupo WHERE id = ?").run(id);
}

/**
 * HU-14. Agrega estudiantes registrados y activos, uno o varios de una vez:
 * entran todos o ninguno, y el error nombra al primero que no se pudo. La
 * cuenta de docente no se encuentra por esta vía, igual que en la gestión de
 * cuentas (HU-05).
 */
export function agregarIntegrantes(grupoId: number, usuarioIds: number[]): GrupoDetalle {
  resumen(grupoId);
  const buscar = db().prepare("SELECT nombre, estado FROM usuario WHERE id = ? AND rol = 'estudiante'");
  const integra = db().prepare("SELECT 1 FROM pertenencia WHERE grupo_id = ? AND usuario_id = ?");
  const insertar = db().prepare("INSERT INTO pertenencia (grupo_id, usuario_id) VALUES (?, ?)");
  db().transaction(() => {
    for (const usuarioId of usuarioIds) {
      const usuario = buscar.get(usuarioId) as { nombre: string; estado: string } | undefined;
      if (!usuario) throw new ErrorHttp(404, "No existe una cuenta de estudiante con ese identificador.");
      if (usuario.estado === "desactivada") throw new ErrorHttp(400, `La cuenta de ${usuario.nombre} está desactivada. Reactívala antes de agregarla a un grupo.`);
      if (integra.get(grupoId, usuarioId)) throw new ErrorHttp(409, `${usuario.nombre} ya integra este grupo.`);
      insertar.run(grupoId, usuarioId);
    }
  })();
  return obtenerGrupo(grupoId);
}

/** HU-14. Quita a un estudiante del grupo; sus soluciones y retroalimentaciones se conservan. */
export function quitarIntegrante(grupoId: number, usuarioId: number): GrupoDetalle {
  resumen(grupoId);
  const r = db().prepare("DELETE FROM pertenencia WHERE grupo_id = ? AND usuario_id = ?").run(grupoId, usuarioId);
  if (r.changes === 0) throw new ErrorHttp(404, "Ese estudiante no integra este grupo.");
  return obtenerGrupo(grupoId);
}
