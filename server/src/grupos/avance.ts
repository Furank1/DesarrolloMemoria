import { Diagrama, nivelAlcanzado, type AvanceGrupo, type Dificultad, type SolucionIntegrante } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { rutaDelEstudiante } from "../progresion/ruta.js";
import { rutaDe } from "./ruta.js";

/*
 * HU-17. Avance de los integrantes de un grupo, para que el docente vea
 * quiénes están atrasados y en qué ejercicios se detienen. Usa la misma regla
 * de progresión que ve el estudiante (HU-16). El historial de
 * retroalimentaciones de los estudiantes no se expone aquí.
 */

function nombreDelGrupo(grupoId: number): string {
  const g = db().prepare("SELECT nombre FROM grupo WHERE id = ?").get(grupoId) as { nombre: string } | undefined;
  if (!g) throw new ErrorHttp(404, "No existe un grupo con ese identificador.");
  return g.nombre;
}

/** HU-17. Por integrante: nivel alcanzado, completados y estado de cada ejercicio. Por ejercicio: cuántos lo completaron. */
export function avanceGrupo(grupoId: number): AvanceGrupo {
  nombreDelGrupo(grupoId);
  const miembros = db()
    .prepare(
      `SELECT u.id, u.nombre, u.correo,
              (SELECT MAX(MAX(d.actualizado_en, COALESCE(d.terminado_en, '')))
               FROM diagrama d JOIN grupo_ejercicio ge ON ge.ejercicio_id = d.ejercicio_id AND ge.grupo_id = p.grupo_id
               WHERE d.usuario_id = u.id) AS ultimaActividad
       FROM pertenencia p JOIN usuario u ON u.id = p.usuario_id
       WHERE p.grupo_id = ? ORDER BY u.nombre COLLATE NOCASE`,
    )
    .all(grupoId) as { id: number; nombre: string; correo: string; ultimaActividad: string | null }[];

  const integrantes = miembros.map((m) => {
    const ruta = rutaDelEstudiante(grupoId, m.id);
    const estados = Object.fromEntries(ruta.niveles.flatMap((n) => n.ejercicios.map((e) => [e.id, e.estado])));
    return { ...m, nivel: nivelAlcanzado(ruta.niveles), completados: ruta.completados, estados };
  });

  const ejercicios = rutaDe(grupoId).flatMap((n) =>
    n.ejercicios.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      nivel: n.nivel,
      completados: integrantes.filter((i) => i.estados[e.id] === "terminado").length,
    })),
  );
  return { integrantes, ejercicios };
}

/**
 * HU-17. La solución que un integrante lleva en un ejercicio de la ruta del
 * grupo, para mirarla. Lo que no corresponde al grupo responde como inexistente.
 */
export function solucionDeIntegrante(grupoId: number, usuarioId: number, ejercicioId: number): SolucionIntegrante {
  const grupo = { id: grupoId, nombre: nombreDelGrupo(grupoId) };
  const integrante = db()
    .prepare("SELECT u.id, u.nombre FROM pertenencia p JOIN usuario u ON u.id = p.usuario_id WHERE p.grupo_id = ? AND p.usuario_id = ?")
    .get(grupoId, usuarioId) as { id: number; nombre: string } | undefined;
  if (!integrante) throw new ErrorHttp(404, "Ese estudiante no integra este grupo.");
  const fila = db()
    .prepare(
      `SELECT e.id, e.titulo, e.minimundo, e.dificultad, d.contenido_json, d.terminado_en, d.actualizado_en
       FROM grupo_ejercicio ge
       JOIN ejercicio e ON e.id = ge.ejercicio_id
       LEFT JOIN diagrama d ON d.ejercicio_id = e.id AND d.usuario_id = ?
       WHERE ge.grupo_id = ? AND ge.ejercicio_id = ?`,
    )
    .get(usuarioId, grupoId, ejercicioId) as
    | { id: number; titulo: string; minimundo: string; dificultad: Dificultad; contenido_json: string | null; terminado_en: string | null; actualizado_en: string | null }
    | undefined;
  if (!fila) throw new ErrorHttp(404, "Ese ejercicio no está en la ruta de este grupo.");
  if (fila.contenido_json === null) throw new ErrorHttp(404, `${integrante.nombre} aún no empieza este ejercicio.`);
  return {
    grupo,
    integrante,
    ejercicio: { id: fila.id, titulo: fila.titulo, minimundo: fila.minimundo, dificultad: fila.dificultad },
    contenido: Diagrama.parse(JSON.parse(fila.contenido_json)),
    terminadoEn: fila.terminado_en,
    actualizadoEn: fila.actualizado_en!,
  };
}
