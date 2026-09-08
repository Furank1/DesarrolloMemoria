import bcrypt from "bcrypt";
import type Database from "better-sqlite3";
import { config } from "../config.js";

/**
 * Crea la cuenta única de docente si no existe todavía. El registro público
 * nunca crea docentes, así que esta es la única vía (Rol_Administrador.md §3.5).
 */
export function asegurarDocente(db: Database.Database): "creado" | "existente" {
  const existe = db.prepare("SELECT 1 FROM usuario WHERE rol = 'docente' LIMIT 1").get();
  if (existe) return "existente";
  const hash = bcrypt.hashSync(config.docente.contrasena, 10);
  db.prepare(
    "INSERT INTO usuario (nombre, correo, contrasena_hash, rol) VALUES (?, ?, ?, 'docente')",
  ).run(config.docente.nombre, config.docente.correo, hash);
  return "creado";
}
