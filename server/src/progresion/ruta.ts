import { extractoDe, type Dificultad, type EjercicioDisponible, type EstadoResolucion, type RutaEstudiante } from "@der/shared";
import { db } from "../db/conexion.js";
import { calcularNiveles } from "./calculo.js";

/*
 * HU-16. La ruta de un grupo vista por uno de sus integrantes. Lee la base y
 * aplica la regla de `calculo.ts`; los niveles que la regla desbloquea por
 * primera vez quedan registrados, para que no vuelvan a bloquearse. Este
 * archivo no depende de otros servicios: lo usan la política de acceso, la
 * progresión del estudiante y el avance del grupo (HU-17).
 */

interface FilaRuta {
  id: number;
  titulo: string;
  minimundo: string;
  nivel: Dificultad;
  diagrama_id: number | null;
  elementos: number | null;
  terminado_en: string | null;
  actualizado_en: string | null;
  retroalimentaciones: number;
}

function estadoDe(f: FilaRuta): EstadoResolucion {
  if (f.terminado_en) return "terminado";
  return f.diagrama_id !== null && (f.elementos ?? 0) > 0 ? "en-curso" : "sin-empezar";
}

/** Ruta del grupo con el avance del estudiante. No comprueba que lo integre: eso lo hace quien la pide. */
export function rutaDelEstudiante(grupoId: number, usuarioId: number): RutaEstudiante {
  const grupo = db().prepare("SELECT id, nombre, COALESCE(descripcion, '') AS descripcion FROM grupo WHERE id = ?").get(grupoId) as RutaEstudiante["grupo"];
  const filas = db()
    .prepare(
      `SELECT e.id, e.titulo, e.minimundo, e.dificultad AS nivel, d.id AS diagrama_id, d.terminado_en, d.actualizado_en,
              json_array_length(d.contenido_json, '$.nodos') AS elementos,
              (SELECT COUNT(*) FROM retroalimentacion r WHERE r.diagrama_id = d.id) AS retroalimentaciones
       FROM grupo_ejercicio ge
       JOIN ejercicio e ON e.id = ge.ejercicio_id AND e.estado = 'publicado'
       LEFT JOIN diagrama d ON d.ejercicio_id = e.id AND d.usuario_id = ?
       WHERE ge.grupo_id = ?
       ORDER BY ge.orden, e.titulo COLLATE NOCASE, e.id`,
    )
    .all(usuarioId, grupoId) as FilaRuta[];
  const registrados = new Set(
    (db().prepare("SELECT nivel FROM nivel_desbloqueado WHERE grupo_id = ? AND usuario_id = ?").all(grupoId, usuarioId) as { nivel: Dificultad }[]).map(
      (f) => f.nivel,
    ),
  );

  const { niveles, nuevos } = calcularNiveles(
    filas.map((f) => ({ ...f, completado: f.terminado_en !== null })),
    registrados,
  );
  if (nuevos.length) {
    const registrar = db().prepare("INSERT OR IGNORE INTO nivel_desbloqueado (grupo_id, usuario_id, nivel) VALUES (?, ?, ?)");
    for (const nivel of nuevos) registrar.run(grupoId, usuarioId, nivel);
  }

  const aDisponible = (f: FilaRuta, desbloqueado: boolean): EjercicioDisponible => ({
    id: f.id,
    titulo: f.titulo,
    dificultad: f.nivel,
    estado: estadoDe(f),
    actualizadoEn: f.diagrama_id !== null ? f.actualizado_en : null,
    retroalimentaciones: f.retroalimentaciones,
    extracto: desbloqueado ? extractoDe(f.minimundo) : null,
  });
  return {
    grupo,
    niveles: niveles.map((n) => ({ nivel: n.nivel, desbloqueado: n.desbloqueado, faltan: n.faltan, ejercicios: n.ejercicios.map((f) => aDisponible(f, n.desbloqueado)) })),
    completados: filas.filter((f) => f.terminado_en !== null).length,
    total: filas.length,
  };
}

/** Grupos del estudiante que tienen el ejercicio en su ruta. */
export function gruposConEjercicioDe(usuarioId: number, ejercicioId: number): number[] {
  return (
    db()
      .prepare(
        `SELECT ge.grupo_id AS id FROM grupo_ejercicio ge
         JOIN pertenencia p ON p.grupo_id = ge.grupo_id AND p.usuario_id = ?
         WHERE ge.ejercicio_id = ?`,
      )
      .all(usuarioId, ejercicioId) as { id: number }[]
  ).map((g) => g.id);
}
