import type { CuentaEliminada, CuentaEstudiante, EstadoCuenta, ImpactoEliminacion } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";

interface FilaCuenta {
  id: number;
  nombre: string;
  correo: string;
  estado: EstadoCuenta;
  creado_en: string;
  desactivado_en: string | null;
}

/**
 * Busca una cuenta de estudiante. La cuenta de docente no se encuentra por
 * esta vía, así que ninguna operación de este módulo puede tocarla.
 */
function estudiante(id: number): FilaCuenta {
  const fila = db()
    .prepare("SELECT id, nombre, correo, estado, creado_en, desactivado_en FROM usuario WHERE id = ? AND rol = 'estudiante'")
    .get(id) as FilaCuenta | undefined;
  if (!fila) throw new ErrorHttp(404, "No existe una cuenta de estudiante con ese identificador.");
  return fila;
}

function gruposDe(id: number): CuentaEstudiante["grupos"] {
  return db()
    .prepare("SELECT g.id, g.nombre FROM pertenencia p JOIN grupo g ON g.id = p.grupo_id WHERE p.usuario_id = ? ORDER BY g.nombre")
    .all(id) as CuentaEstudiante["grupos"];
}

function aCuenta(fila: FilaCuenta): CuentaEstudiante {
  return {
    id: fila.id,
    nombre: fila.nombre,
    correo: fila.correo,
    estado: fila.estado,
    creadoEn: fila.creado_en,
    desactivadoEn: fila.desactivado_en,
    grupos: gruposDe(fila.id),
  };
}

/** HU-05. Todas las cuentas de estudiante; la de docente no se lista. */
export function listarCuentas(): CuentaEstudiante[] {
  const filas = db()
    .prepare("SELECT id, nombre, correo, estado, creado_en, desactivado_en FROM usuario WHERE rol = 'estudiante' ORDER BY nombre COLLATE NOCASE")
    .all() as FilaCuenta[];
  return filas.map(aCuenta);
}

/**
 * HU-05. Desactivar conserva los datos, impide entrar y retira la cuenta de
 * sus grupos. Reactivar no la devuelve a los grupos que tenía.
 */
export function cambiarEstado(id: number, estado: EstadoCuenta): CuentaEstudiante {
  estudiante(id);
  db().transaction(() => {
    if (estado === "desactivada") {
      db()
        .prepare("UPDATE usuario SET estado = 'desactivada', desactivado_en = COALESCE(desactivado_en, datetime('now')) WHERE id = ?")
        .run(id);
      db().prepare("DELETE FROM pertenencia WHERE usuario_id = ?").run(id);
    } else {
      db().prepare("UPDATE usuario SET estado = 'activa', desactivado_en = NULL WHERE id = ?").run(id);
    }
  })();
  return aCuenta(estudiante(id));
}

/** HU-05. Lo que se perdería al eliminar la cuenta. */
export function impactoEliminacion(id: number): ImpactoEliminacion {
  estudiante(id);
  const contar = (sql: string) => (db().prepare(sql).get(id) as { n: number }).n;
  return {
    diagramas: contar("SELECT COUNT(*) AS n FROM diagrama WHERE usuario_id = ?"),
    retroalimentaciones: contar(
      "SELECT COUNT(*) AS n FROM retroalimentacion r JOIN diagrama d ON d.id = r.diagrama_id WHERE d.usuario_id = ?",
    ),
    grupos: contar("SELECT COUNT(*) AS n FROM pertenencia WHERE usuario_id = ?"),
  };
}

/**
 * HU-05. Elimina la cuenta de forma definitiva. Las claves foráneas borran en
 * cascada sus diagramas, retroalimentaciones, pertenencias y tokens de
 * recuperación. Queda una constancia en cuenta_eliminada.
 */
export function eliminarCuenta(id: number): void {
  const fila = estudiante(id);
  db().transaction(() => {
    db()
      .prepare("INSERT INTO cuenta_eliminada (usuario_id, nombre, correo, registrado_en) VALUES (?, ?, ?, ?)")
      .run(fila.id, fila.nombre, fila.correo, fila.creado_en);
    db().prepare("DELETE FROM usuario WHERE id = ?").run(id);
  })();
}

/** HU-05. Constancias de cuentas eliminadas, de la más reciente a la más antigua. */
export function listarEliminadas(): CuentaEliminada[] {
  return db()
    .prepare(
      `SELECT id, nombre, correo, registrado_en AS registradoEn, eliminado_en AS eliminadoEn
       FROM cuenta_eliminada ORDER BY eliminado_en DESC, id DESC`,
    )
    .all() as CuentaEliminada[];
}
