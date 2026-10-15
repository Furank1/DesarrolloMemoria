import {
  DIAS_SIN_ACTIVIDAD,
  Dificultad,
  type ActividadSemanal,
  type CifraSemanal,
  type EjercicioTrabado,
  type GrupoSinActividad,
  type PanelDocente,
  type ResumenGrupoPanel,
} from "@der/shared";
import { db } from "../db/conexion.js";
import { avanceGrupo } from "../grupos/avance.js";

/*
 * Panel del docente (mejora sin historia propia). Resume, con las mismas
 * reglas de progresión que ven los estudiantes (HU-16) y el avance de cada
 * grupo (HU-17), lo que el docente puede atender ahora. De las
 * retroalimentaciones solo cuenta cuántas se pidieron: su contenido y el
 * historial de cada estudiante son privados (HU-21).
 *
 * Las fechas se guardan con datetime('now') (texto UTC), así que se comparan
 * como texto contra los límites que calcula SQLite.
 */

const HACE_UNA_SEMANA = "datetime('now', '-7 days')";
const HACE_DOS_SEMANAS = "datetime('now', '-14 days')";
const LIMITE_SIN_ACTIVIDAD = `datetime('now', '-${DIAS_SIN_ACTIVIDAD} days')`;

/** Cuántos ejercicios trabados se muestran: el panel señala dónde mirar, el detalle está en el avance de cada grupo. */
const MAXIMO_TRABADOS = 5;

interface ActividadIntegrante {
  id: number;
  nombre: string;
  activa: number;
  /** Último cambio en una solución de un ejercicio de la ruta del grupo; null si nunca trabajó en ella. */
  ultima: string | null;
  /** Trabajó en la ruta en la última semana. */
  reciente: number;
  /** Ni trabajó en la ruta ni entró al grupo dentro del plazo de inactividad. */
  inactivo: number;
}

function actividadDe(grupoId: number): Map<number, ActividadIntegrante> {
  const filas = db()
    .prepare(
      `SELECT a.*, COALESCE(a.ultima >= ${HACE_UNA_SEMANA}, 0) AS reciente,
              MAX(COALESCE(a.ultima, ''), a.agregado_en) < ${LIMITE_SIN_ACTIVIDAD} AS inactivo
       FROM (
         SELECT u.id, u.nombre, u.estado = 'activa' AS activa, p.agregado_en,
                (SELECT MAX(MAX(d.actualizado_en, COALESCE(d.terminado_en, '')))
                 FROM diagrama d JOIN grupo_ejercicio ge ON ge.ejercicio_id = d.ejercicio_id AND ge.grupo_id = p.grupo_id
                 WHERE d.usuario_id = u.id) AS ultima
         FROM pertenencia p JOIN usuario u ON u.id = p.usuario_id
         WHERE p.grupo_id = ?
       ) a`,
    )
    .all(grupoId) as ActividadIntegrante[];
  return new Map(filas.map((f) => [f.id, f]));
}

interface Grupo {
  resumen: ResumenGrupoPanel;
  sinActividad: GrupoSinActividad | null;
}

function resumirGrupo(id: number, nombre: string): Grupo {
  const avance = avanceGrupo(id);
  const actividad = actividadDe(id);
  const total = avance.ejercicios.length;
  const integrantes = avance.integrantes.length;
  const niveles = Dificultad.options.filter((n) => avance.ejercicios.some((e) => e.nivel === n));

  const sinActividad = total
    ? avance.integrantes
        .filter((i) => i.completados < total)
        .map((i) => actividad.get(i.id)!)
        // Una cuenta desactivada no puede entrar: no es algo que el docente resuelva desde el avance.
        .filter((a) => a.activa && a.inactivo)
        .map((a) => ({ id: a.id, nombre: a.nombre, ultimaActividad: a.ultima }))
    : [];

  return {
    resumen: {
      id,
      nombre,
      integrantes,
      ejercicios: total,
      avance: integrantes && total ? avance.integrantes.reduce((suma, i) => suma + i.completados / total, 0) / integrantes : null,
      porNivel: niveles.map((nivel) => ({ nivel, integrantes: avance.integrantes.filter((i) => i.nivel === nivel).length })),
      activos: [...actividad.values()].filter((a) => a.reciente).length,
    },
    sinActividad: sinActividad.length ? { grupo: { id, nombre }, estudiantes: sinActividad } : null,
  };
}

/**
 * Ejercicios de alguna ruta con más soluciones empezadas y sin terminar; a
 * igualdad, los que menos terminan quienes los empiezan. Una solución vacía
 * no cuenta como empezada, igual que en la progresión.
 */
function ejerciciosTrabados(): EjercicioTrabado[] {
  return db()
    .prepare(
      `SELECT id, titulo, dificultad, empezados, terminados FROM (
         SELECT e.id, e.titulo, e.dificultad,
                SUM(d.terminado_en IS NOT NULL OR json_array_length(d.contenido_json, '$.nodos') > 0) AS empezados,
                SUM(d.terminado_en IS NOT NULL) AS terminados
         FROM ejercicio e
         JOIN diagrama d ON d.ejercicio_id = e.id
         JOIN usuario u ON u.id = d.usuario_id AND u.rol = 'estudiante'
         WHERE e.estado = 'publicado' AND EXISTS (SELECT 1 FROM grupo_ejercicio ge WHERE ge.ejercicio_id = e.id)
         GROUP BY e.id
       )
       WHERE empezados > terminados
       ORDER BY empezados - terminados DESC, CAST(terminados AS REAL) / empezados, titulo COLLATE NOCASE
       LIMIT ?`,
    )
    .all(MAXIMO_TRABADOS) as EjercicioTrabado[];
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

/**
 * El primer nivel de cada ruta se registra como desbloqueado apenas el
 * estudiante la abre, sin haber logrado nada: solo cuentan los siguientes.
 */
function nivelesDesbloqueados(): CifraSemanal {
  const primero = new Map<number, Dificultad>();
  const filas = db().prepare("SELECT DISTINCT ge.grupo_id AS grupo, e.dificultad AS nivel FROM grupo_ejercicio ge JOIN ejercicio e ON e.id = ge.ejercicio_id").all() as {
    grupo: number;
    nivel: Dificultad;
  }[];
  for (const f of filas) {
    const actual = primero.get(f.grupo);
    if (!actual || Dificultad.options.indexOf(f.nivel) < Dificultad.options.indexOf(actual)) primero.set(f.grupo, f.nivel);
  }
  const desbloqueos = db()
    .prepare(
      `SELECT grupo_id AS grupo, nivel, desbloqueado_en >= ${HACE_UNA_SEMANA} AS reciente
       FROM nivel_desbloqueado WHERE desbloqueado_en >= ${HACE_DOS_SEMANAS}`,
    )
    .all() as { grupo: number; nivel: Dificultad; reciente: number }[];
  const cuentan = desbloqueos.filter((d) => primero.has(d.grupo) && primero.get(d.grupo) !== d.nivel);
  return { actual: cuentan.filter((d) => d.reciente).length, anterior: cuentan.filter((d) => !d.reciente).length };
}

function actividadSemanal(): ActividadSemanal {
  const deEstudiantes = "JOIN usuario u ON u.id = d.usuario_id AND u.rol = 'estudiante'";
  return {
    completados: semanal(`SELECT d.id AS clave, d.terminado_en AS fecha FROM diagrama d ${deEstudiantes} WHERE d.ejercicio_id IS NOT NULL`),
    niveles: nivelesDesbloqueados(),
    // Cualquier diagrama cuenta, también la práctica libre: es actividad en la plataforma.
    estudiantesActivos: semanal(`SELECT d.usuario_id AS clave, d.actualizado_en AS fecha FROM diagrama d ${deEstudiantes}`),
    retroalimentaciones: semanal(`SELECT r.id AS clave, r.creado_en AS fecha FROM retroalimentacion r JOIN diagrama d ON d.id = r.diagrama_id ${deEstudiantes}`),
  };
}

/** Mejora sin historia. Resumen del curso para la página de inicio del docente. */
export function panelDocente(): PanelDocente {
  const grupos = (db().prepare("SELECT id, nombre FROM grupo ORDER BY nombre COLLATE NOCASE, id").all() as { id: number; nombre: string }[]).map((g) =>
    resumirGrupo(g.id, g.nombre),
  );
  return {
    atencion: {
      sinGrupo: db()
        .prepare(
          `SELECT id, nombre FROM usuario u
           WHERE rol = 'estudiante' AND estado = 'activa' AND NOT EXISTS (SELECT 1 FROM pertenencia p WHERE p.usuario_id = u.id)
           ORDER BY nombre COLLATE NOCASE`,
        )
        .all() as { id: number; nombre: string }[],
      rutasVacias: grupos
        .filter((g) => g.resumen.integrantes > 0 && g.resumen.ejercicios === 0)
        .map((g) => ({ id: g.resumen.id, nombre: g.resumen.nombre, integrantes: g.resumen.integrantes })),
      sinActividad: grupos.flatMap((g) => (g.sinActividad ? [g.sinActividad] : [])),
      borradores: db().prepare("SELECT id, titulo FROM ejercicio WHERE estado = 'borrador' ORDER BY actualizado_en DESC, id DESC").all() as { id: number; titulo: string }[],
    },
    grupos: grupos.map((g) => g.resumen),
    trabados: ejerciciosTrabados(),
    semana: actividadSemanal(),
  };
}
