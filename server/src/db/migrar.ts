import type Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), "migraciones");

/**
 * Aplica en orden los archivos .sql de la carpeta migraciones que aún no se
 * hayan ejecutado. Cada archivo corre dentro de una transacción y queda
 * registrado en la tabla `migracion`, así que es seguro llamar a esta función
 * en cada arranque.
 */
export function aplicarMigraciones(db: Database.Database): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS migracion (
    nombre TEXT PRIMARY KEY,
    aplicada_en TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const hechas = new Set(
    (db.prepare("SELECT nombre FROM migracion").all() as { nombre: string }[]).map((f) => f.nombre),
  );
  const archivos = fs
    .readdirSync(carpeta)
    .filter((a) => a.endsWith(".sql"))
    .sort();
  const aplicadas: string[] = [];
  for (const archivo of archivos) {
    if (hechas.has(archivo)) continue;
    const sql = fs.readFileSync(path.join(carpeta, archivo), "utf-8");
    db.transaction(() => {
      db.exec(sql);
      db.prepare("INSERT INTO migracion (nombre) VALUES (?)").run(archivo);
    })();
    aplicadas.push(archivo);
  }
  return aplicadas;
}

// Uso directo: `npm run db:migrar`
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { db } = await import("./conexion.js");
  const conexion = db();
  const hechas = conexion.prepare("SELECT nombre FROM migracion ORDER BY nombre").all() as { nombre: string }[];
  console.log(`Migraciones aplicadas: ${hechas.map((m) => m.nombre).join(", ") || "ninguna"}`);
}
