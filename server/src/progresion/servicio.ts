import type { RutaEstudiante } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { rutaDelEstudiante } from "./ruta.js";

/** HU-16. Los grupos del estudiante, por nombre, cada uno con su ruta y su avance. */
export function misGrupos(usuarioId: number): RutaEstudiante[] {
  const grupos = db()
    .prepare(
      `SELECT g.id FROM pertenencia p JOIN grupo g ON g.id = p.grupo_id
       WHERE p.usuario_id = ? ORDER BY g.nombre COLLATE NOCASE, g.id`,
    )
    .all(usuarioId) as { id: number }[];
  return grupos.map((g) => rutaDelEstudiante(g.id, usuarioId));
}

/** HU-16. Un grupo del estudiante. Un grupo que no integra responde como inexistente. */
export function grupoDelEstudiante(usuarioId: number, grupoId: number): RutaEstudiante {
  if (!db().prepare("SELECT 1 FROM pertenencia WHERE grupo_id = ? AND usuario_id = ?").get(grupoId, usuarioId)) {
    throw new ErrorHttp(404, "No integras un grupo con ese identificador.");
  }
  return rutaDelEstudiante(grupoId, usuarioId);
}
