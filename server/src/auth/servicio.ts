import bcrypt from "bcrypt";
import type { LoginEntrada, RegistroEntrada, SesionRespuesta, UsuarioPublico } from "@der/shared";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { firmarSesion } from "./jwt.js";

interface FilaUsuario {
  id: number;
  nombre: string;
  correo: string;
  contrasena_hash: string;
  rol: "estudiante" | "docente";
  estado: "activa" | "desactivada";
}

const COLUMNAS_PUBLICAS = "id, nombre, correo, rol, estado";

function aPublico(fila: FilaUsuario): UsuarioPublico {
  return { id: fila.id, nombre: fila.nombre, correo: fila.correo, rol: fila.rol, estado: fila.estado };
}

/** HU-01. Crea siempre una cuenta de estudiante. */
export function registrar(datos: RegistroEntrada): UsuarioPublico {
  const repetido = db().prepare("SELECT 1 FROM usuario WHERE correo = ?").get(datos.correo);
  if (repetido) {
    throw new ErrorHttp(409, "Ya existe una cuenta con ese correo.", {
      correo: "Ya existe una cuenta con ese correo.",
    });
  }
  const hash = bcrypt.hashSync(datos.contrasena, 10);
  const resultado = db()
    .prepare("INSERT INTO usuario (nombre, correo, contrasena_hash, rol) VALUES (?, ?, ?, 'estudiante')")
    .run(datos.nombre, datos.correo, hash);
  return buscarPorId(Number(resultado.lastInsertRowid))!;
}

/** HU-02. */
export function iniciarSesion(datos: LoginEntrada): SesionRespuesta {
  const fila = db()
    .prepare(`SELECT ${COLUMNAS_PUBLICAS}, contrasena_hash FROM usuario WHERE correo = ?`)
    .get(datos.correo) as FilaUsuario | undefined;
  // Mismo mensaje para correo inexistente y contraseña incorrecta, para no revelar cuál falló.
  const credencialesMal = new ErrorHttp(401, "Correo o contraseña incorrectos.");
  if (!fila) throw credencialesMal;
  if (!bcrypt.compareSync(datos.contrasena, fila.contrasena_hash)) throw credencialesMal;
  if (fila.estado === "desactivada") {
    throw new ErrorHttp(403, "Esta cuenta está desactivada. Contacta al docente.");
  }
  const usuario = aPublico(fila);
  return { token: firmarSesion({ sub: usuario.id, rol: usuario.rol }), usuario };
}

export function buscarPorId(id: number): UsuarioPublico | null {
  const fila = db().prepare(`SELECT ${COLUMNAS_PUBLICAS} FROM usuario WHERE id = ?`).get(id) as
    | FilaUsuario
    | undefined;
  return fila ? aPublico(fila) : null;
}
