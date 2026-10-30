import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { adoptarBaseEntrante } from "./entrante.js";
import { aplicarMigraciones } from "./migrar.js";

let instancia: Database.Database | null = null;

/** Abre (y crea si hace falta) la base de datos, aplica migraciones y la deja lista. */
export function db(): Database.Database {
  if (instancia) return instancia;
  if (config.dbRuta !== ":memory:") {
    fs.mkdirSync(path.dirname(config.dbRuta), { recursive: true });
    adoptarBaseEntrante(config.dbRuta);
  }
  instancia = new Database(config.dbRuta);
  instancia.pragma("journal_mode = WAL");
  instancia.pragma("foreign_keys = ON");
  aplicarMigraciones(instancia);
  return instancia;
}

/** Solo para pruebas: cierra y descarta la instancia para que la siguiente prueba parta limpia. */
export function cerrarDb(): void {
  instancia?.close();
  instancia = null;
}
