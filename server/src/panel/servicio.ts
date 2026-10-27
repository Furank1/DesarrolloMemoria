import { Dificultad, type ActividadSemanal, type CifraSemanal, type PanelDocente, type ResumenGrupoPanel } from "@der/shared";
import { db } from "../db/conexion.js";
import { avanceGrupo } from "../grupos/avance.js";

/*
 * Panel del docente (mejora sin historia propia). Resume, con las mismas
 * reglas de progresión que ven los estudiantes (HU-16) y el avance de cada
 * grupo (HU-17), cómo avanza cada grupo y la actividad de la semana. De las
 * retroalimentaciones solo cuenta cuántas se pidieron: su contenido y el
 * historial de cada estudiante son privados (HU-21).
 *
 * Las fechas se guardan con datetime('now') (texto UTC), así que se comparan
 * como texto contra los límites que calcula SQLite.
 */

const HACE_UNA_SEMANA = "datetime('now', '-7 days')";
const HACE_DOS_SEMANAS = "datetime('now', '-14 days')";

/** Integrantes del grupo que trabajaron en un ejercicio de su ruta en la última semana. */
function activosEnLaSemana(grupoId: number): number {
  return (
    db()
      .prepare(
        `SELECT COUNT(DISTINCT p.usuario_id) AS n
         FROM pertenencia p
         JOIN diagrama d ON d.usuario_id = p.usuario_id
         JOIN grupo_ejercicio ge ON ge.ejercicio_id = d.ejercicio_id AND ge.grupo_id = p.grupo_id
         WHERE p.grupo_id = ? AND MAX(d.actualizado_en, COALESCE(d.terminado_en, '')) >= ${HACE_UNA_SEMANA}`,
      )
      .get(grupoId) as { n: number }
  ).n;
}

function resumirGrupo(id: number, nombre: string): ResumenGrupoPanel {
  const avance = avanceGrupo(id);
  const total = avance.ejercicios.length;
  const integrantes = avance.integrantes.length;
  const niveles = Dificultad.options.filter((n) => avance.ejercicios.some((e) => e.nivel === n));
  return {
    id,
    nombre,
    integrantes,
    ejercicios: total,
    avance: integrantes && total ? avance.integrantes.reduce((suma, i) => suma + i.completados / total, 0) / integrantes : null,
    porNivel: niveles.map((nivel) => ({ nivel, integrantes: avance.integrantes.filter((i) => i.nivel === nivel).length })),
    activos: activosEnLaSemana(id),
  };
}

/** Cuenta las claves distintas cuya fecha cae en la última semana y en la anterior. */
function semanal(consulta: string): CifraSemanal {
  return db()
    .prepare(
      `SELECT COUNT(DISTINCT CASE WHEN fecha >= ${HACE_UNA_SEMANA} THEN clave END) AS actual,
              COUNT(DISTINCT CASE WHEN fecha >= ${HACE_DOS_SEMANAS} AND fecha < ${HACE_UNA_SEMANA} THEN clave END) AS anterior
       FROM (${consulta})`,
    )
    .get() as CifraSemanal;
}

function actividadSemanal(): ActividadSemanal {
  const deEstudiantes = "JOIN usuario u ON u.id = d.usuario_id AND u.rol = 'estudiante'";
  return {
    // Cualquier diagrama cuenta, también la práctica libre: es actividad en la plataforma.
    estudiantesActivos: semanal(`SELECT d.usuario_id AS clave, d.actualizado_en AS fecha FROM diagrama d ${deEstudiantes}`),
    completados: semanal(`SELECT d.id AS clave, d.terminado_en AS fecha FROM diagrama d ${deEstudiantes} WHERE d.ejercicio_id IS NOT NULL`),
    retroalimentaciones: semanal(`SELECT r.id AS clave, r.creado_en AS fecha FROM retroalimentacion r JOIN diagrama d ON d.id = r.diagrama_id ${deEstudiantes}`),
  };
}

/** Mejora sin historia. Resumen del curso para la página de inicio del docente. */
export function panelDocente(): PanelDocente {
  const grupos = db().prepare("SELECT id, nombre FROM grupo ORDER BY nombre COLLATE NOCASE, id").all() as { id: number; nombre: string }[];
  return {
    grupos: grupos.map((g) => resumirGrupo(g.id, g.nombre)),
    semana: actividadSemanal(),
  };
}
