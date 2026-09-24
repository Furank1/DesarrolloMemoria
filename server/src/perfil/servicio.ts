import bcrypt from "bcrypt";
import type { CambioContrasenaEntrada, PerfilEntrada, UsuarioPublico } from "@der/shared";
import { buscarPorId, type FilaUsuario } from "../auth/servicio.js";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";

function filaDe(id: number): Pick<FilaUsuario, "correo" | "contrasena_hash"> {
  return db().prepare("SELECT correo, contrasena_hash FROM usuario WHERE id = ?").get(id) as Pick<
    FilaUsuario,
    "correo" | "contrasena_hash"
  >;
}

/** HU-04. Actualiza nombre y correo. El rol no forma parte de la entrada, así que no cambia. */
export function actualizarPerfil(id: number, datos: PerfilEntrada): UsuarioPublico {
  const fila = filaDe(id);
  // La columna correo es COLLATE NOCASE, pero Correo ya llega en minúsculas.
  if (datos.correo !== fila.correo.toLowerCase()) {
    if (!datos.contrasenaActual || !bcrypt.compareSync(datos.contrasenaActual, fila.contrasena_hash)) {
      throw new ErrorHttp(400, "Para cambiar el correo, confirma tu contraseña actual.", {
        contrasenaActual: "La contraseña no es correcta.",
      });
    }
    const repetido = db().prepare("SELECT 1 FROM usuario WHERE correo = ? AND id <> ?").get(datos.correo, id);
    if (repetido) {
      throw new ErrorHttp(409, "Ya existe una cuenta con ese correo.", {
        correo: "Ya existe una cuenta con ese correo.",
      });
    }
  }
  db().prepare("UPDATE usuario SET nombre = ?, correo = ? WHERE id = ?").run(datos.nombre, datos.correo, id);
  return buscarPorId(id)!;
}

/** HU-04. Exige la contraseña actual antes de reemplazarla. */
export function cambiarContrasena(id: number, datos: CambioContrasenaEntrada): void {
  const fila = filaDe(id);
  if (!bcrypt.compareSync(datos.actual, fila.contrasena_hash)) {
    throw new ErrorHttp(400, "La contraseña actual no es correcta.", {
      actual: "La contraseña actual no es correcta.",
    });
  }
  const hash = bcrypt.hashSync(datos.nueva, 10);
  db().prepare("UPDATE usuario SET contrasena_hash = ? WHERE id = ?").run(hash, id);
}
