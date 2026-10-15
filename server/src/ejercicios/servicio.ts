import {
  Diagrama,
  requisitosPublicacion,
  type ActualizarEjercicioEntrada,
  type Dificultad,
  type Ejercicio,
  type EjercicioResumen,
  type EstadoEjercicio,
  type ImpactoEjercicio,
} from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { gruposConEjercicio, prepararCambioDeNivel } from "../grupos/ruta.js";

interface FilaEjercicio {
  id: number;
  titulo: string;
  minimundo: string;
  dificultad: Dificultad | null;
  referencia_json: string | null;
  estado: EstadoEjercicio;
  actualizado_en: string;
}

function fila(id: number): FilaEjercicio {
  const f = db()
    .prepare("SELECT id, titulo, minimundo, dificultad, referencia_json, estado, actualizado_en FROM ejercicio WHERE id = ?")
    .get(id) as FilaEjercicio | undefined;
  if (!f) throw new ErrorHttp(404, "No existe un ejercicio con ese identificador.");
  return f;
}

function aEjercicio(f: FilaEjercicio): Ejercicio {
  return {
    id: f.id,
    titulo: f.titulo,
    minimundo: f.minimundo,
    dificultad: f.dificultad,
    referencia: Diagrama.parse(f.referencia_json ? JSON.parse(f.referencia_json) : {}),
    estado: f.estado,
    actualizadoEn: f.actualizado_en,
  };
}

/** Mensajes por campo de lo que falta para publicar; vacío si se puede. */
function faltantes(e: Ejercicio): Record<string, string> {
  const campos: Record<string, string> = {};
  for (const r of requisitosPublicacion(e)) if (!r.cumple) campos[r.campo] = `Falta: ${r.texto.toLowerCase()}.`;
  return campos;
}

/** HU-12. Todos los ejercicios, del editado más recientemente al más antiguo. */
export function listarEjercicios(): EjercicioResumen[] {
  return db()
    .prepare(
      `SELECT e.id, e.titulo, e.dificultad, e.estado, e.actualizado_en AS actualizadoEn,
              (SELECT COUNT(*) FROM grupo_ejercicio g WHERE g.ejercicio_id = e.id) AS grupos,
              (SELECT COUNT(*) FROM diagrama d WHERE d.ejercicio_id = e.id) AS soluciones
       FROM ejercicio e ORDER BY e.actualizado_en DESC, e.id DESC`,
    )
    .all() as EjercicioResumen[];
}

/** HU-11. Nuevo ejercicio en borrador, sin minimundo ni referencia. */
export function crearEjercicio(titulo: string): Ejercicio {
  const id = Number(db().prepare("INSERT INTO ejercicio (titulo) VALUES (?)").run(titulo).lastInsertRowid);
  return aEjercicio(fila(id));
}

/** HU-11. */
export function obtenerEjercicio(id: number): Ejercicio {
  return aEjercicio(fila(id));
}

/**
 * HU-11 y HU-12. Guarda los campos recibidos. Un ejercicio publicado sigue
 * siendo editable, pero no puede quedar sin lo que exige la publicación. Si
 * cambia su dificultad, cambia también su nivel en las rutas (HU-15).
 */
export function actualizarEjercicio(id: number, datos: ActualizarEjercicioEntrada): Ejercicio {
  const actual = aEjercicio(fila(id));
  const nuevo: Ejercicio = {
    ...actual,
    titulo: datos.titulo ?? actual.titulo,
    minimundo: datos.minimundo ?? actual.minimundo,
    dificultad: datos.dificultad !== undefined ? datos.dificultad : actual.dificultad,
    referencia: datos.referencia ?? actual.referencia,
  };
  if (actual.estado === "publicado") {
    const campos = faltantes(nuevo);
    if (Object.keys(campos).length) {
      throw new ErrorHttp(400, "Un ejercicio publicado no puede quedar incompleto. Despublícalo primero si necesitas vaciarlo.", campos);
    }
  }
  // Solo un ejercicio publicado puede estar en rutas, y ese siempre tiene dificultad.
  const moverEnRutas =
    actual.dificultad && nuevo.dificultad && nuevo.dificultad !== actual.dificultad ? prepararCambioDeNivel(id, actual.dificultad, nuevo.dificultad) : null;
  db().transaction(() => {
    db()
      .prepare(
        `UPDATE ejercicio SET titulo = ?, minimundo = ?, dificultad = ?, referencia_json = ?, actualizado_en = datetime('now') WHERE id = ?`,
      )
      .run(nuevo.titulo, nuevo.minimundo, nuevo.dificultad, JSON.stringify(nuevo.referencia), id);
    moverEnRutas?.();
  })();
  return aEjercicio(fila(id));
}

/**
 * HU-12. Publicar exige minimundo, dificultad y un diagrama de referencia con
 * al menos una entidad. Un ejercicio que está en la ruta de un grupo no se
 * despublica: desaparecería de la ruta de sus estudiantes sin que se note (HU-15).
 */
export function cambiarEstadoEjercicio(id: number, estado: EstadoEjercicio): Ejercicio {
  const actual = aEjercicio(fila(id));
  if (estado === "borrador" && actual.estado === "publicado") {
    const grupos = gruposConEjercicio(id);
    if (grupos.length) {
      const nombres = grupos.map((g) => `«${g.nombre}»`).join(", ");
      throw new ErrorHttp(409, `Este ejercicio está en la ruta de ${nombres}. Quítalo de ${grupos.length === 1 ? "esa ruta" : "esas rutas"} antes de despublicarlo.`);
    }
  }
  if (estado === "publicado") {
    const campos = faltantes(actual);
    if (Object.keys(campos).length) throw new ErrorHttp(400, "Todavía no se puede publicar este ejercicio.", campos);
  }
  db().prepare("UPDATE ejercicio SET estado = ?, actualizado_en = datetime('now') WHERE id = ?").run(estado, id);
  return aEjercicio(fila(id));
}

/** HU-12. Lo que se pierde al eliminar, para advertirlo antes. */
export function impactoEjercicio(id: number): ImpactoEjercicio {
  fila(id);
  const contar = (sql: string) => (db().prepare(sql).get(id) as { n: number }).n;
  return {
    grupos: contar("SELECT COUNT(*) AS n FROM grupo_ejercicio WHERE ejercicio_id = ?"),
    soluciones: contar("SELECT COUNT(*) AS n FROM diagrama WHERE ejercicio_id = ?"),
    retroalimentaciones: contar(
      "SELECT COUNT(*) AS n FROM retroalimentacion r JOIN diagrama d ON d.id = r.diagrama_id WHERE d.ejercicio_id = ?",
    ),
  };
}

/**
 * HU-12. Elimina el ejercicio. Las claves foráneas borran en cascada su lugar
 * en las rutas de los grupos y las soluciones de los estudiantes, con sus
 * retroalimentaciones.
 */
export function eliminarEjercicio(id: number): void {
  fila(id);
  db().prepare("DELETE FROM ejercicio WHERE id = ?").run(id);
}
