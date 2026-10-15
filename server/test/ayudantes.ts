import { db } from "../src/db/conexion.js";

/** Id de la cuenta con ese correo. */
export function idDe(correo: string): number {
  return (db().prepare("SELECT id FROM usuario WHERE correo = ?").get(correo) as { id: number }).id;
}

/**
 * HU-16. Un estudiante solo resuelve los ejercicios de la ruta de sus grupos:
 * crea un grupo con estos integrantes y estos ejercicios, cada uno en el nivel
 * de su dificultad y en el orden dado. Devuelve el id del grupo.
 */
export function grupoCon(integrantes: number[], ejercicios: number[], nombre = "Grupo de prueba"): number {
  const grupo = Number(db().prepare("INSERT INTO grupo (nombre) VALUES (?)").run(nombre).lastInsertRowid);
  for (const usuario of integrantes) db().prepare("INSERT INTO pertenencia (grupo_id, usuario_id) VALUES (?, ?)").run(grupo, usuario);
  ejercicios.forEach((ejercicio, orden) =>
    db()
      .prepare("INSERT INTO grupo_ejercicio (grupo_id, ejercicio_id, nivel, orden) SELECT ?, id, dificultad, ? FROM ejercicio WHERE id = ?")
      .run(grupo, orden, ejercicio),
  );
  return grupo;
}
