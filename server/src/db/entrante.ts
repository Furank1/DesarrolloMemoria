import Database from "better-sqlite3";
import fs from "node:fs";

/*
 * Traslado de una base completa a un despliegue. La copia se sube junto a la
 * base en uso con el sufijo `.entrante` (por ejemplo, con scp al volumen de
 * Railway) y se adopta en el siguiente arranque, antes de abrir la base: así
 * nunca se reemplaza un archivo que el servidor tiene abierto. La base que
 * estaba en uso no se borra, queda como respaldo con la fecha del cambio.
 */

export const SUFIJO_ENTRANTE = ".entrante";

/** Archivos que SQLite usa en modo WAL junto a la base. */
const ACOMPANANTES = ["-wal", "-shm"];

/** Comprueba que el archivo sea una base de esta plataforma y que esté íntegra. */
function esBaseValida(ruta: string): boolean {
  let base: Database.Database | null = null;
  try {
    base = new Database(ruta, { readonly: true, fileMustExist: true });
    const integridad = base.pragma("integrity_check", { simple: true });
    const tablas = base.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name IN ('usuario', 'migracion')").all();
    return integridad === "ok" && tablas.length === 2;
  } catch {
    return false;
  } finally {
    base?.close();
  }
}

/**
 * Si junto a la base hay una copia entrante válida, la pone en su lugar.
 * Devuelve la ruta del respaldo de la base anterior, "nueva" si no había
 * base, o null si no había nada que adoptar. Una copia dañada (por ejemplo,
 * una subida que se cortó) no se adopta: se renombra para que no se vuelva a
 * intentar y la base en uso sigue igual.
 */
export function adoptarBaseEntrante(ruta: string, ahora = new Date()): string | null {
  const entrante = ruta + SUFIJO_ENTRANTE;
  if (!fs.existsSync(entrante)) return null;
  const marca = ahora.toISOString().replace(/[:.]/g, "-");
  if (!esBaseValida(entrante)) {
    fs.renameSync(entrante, `${entrante}.rechazada-${marca}`);
    console.error(`[base] ${entrante} no es una base válida de la plataforma; se dejó como .rechazada y se sigue con la actual.`);
    return null;
  }
  let respaldo = "nueva";
  if (fs.existsSync(ruta)) {
    respaldo = `${ruta}.anterior-${marca}`;
    fs.renameSync(ruta, respaldo);
    for (const sufijo of ACOMPANANTES) if (fs.existsSync(ruta + sufijo)) fs.renameSync(ruta + sufijo, respaldo + sufijo);
  }
  fs.renameSync(entrante, ruta);
  console.log(`[base] Se adoptó la base entrante. ${respaldo === "nueva" ? "No había base anterior." : `La anterior quedó en ${respaldo}.`}`);
  return respaldo;
}
