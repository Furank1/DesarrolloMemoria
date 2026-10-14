import bcrypt from "bcrypt";
import crypto from "node:crypto";
import type {
  LoginEntrada,
  RegistroEntrada,
  RestablecerEntrada,
  SesionRespuesta,
  UsuarioPublico,
} from "@der/shared";
import { config } from "../config.js";
import { correo } from "../correo.js";
import { db } from "../db/conexion.js";
import { ErrorHttp } from "../errores.js";
import { firmarSesion } from "./jwt.js";

export interface FilaUsuario {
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

/**
 * Hash contra el que se compara cuando el correo no existe: así esa respuesta
 * tarda lo mismo que una contraseña incorrecta y el tiempo no revela qué
 * correos están registrados. Se calcula la primera vez que hace falta.
 */
let hashFicticio: string | null = null;
const hashDeRelleno = () => (hashFicticio ??= bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10));

/** HU-02. */
export function iniciarSesion(datos: LoginEntrada): SesionRespuesta {
  const fila = db()
    .prepare(`SELECT ${COLUMNAS_PUBLICAS}, contrasena_hash FROM usuario WHERE correo = ?`)
    .get(datos.correo) as FilaUsuario | undefined;
  // Mismo mensaje para correo inexistente y contraseña incorrecta, para no revelar cuál falló.
  const credencialesMal = new ErrorHttp(401, "Correo o contraseña incorrectos.");
  const coincide = bcrypt.compareSync(datos.contrasena, fila?.contrasena_hash ?? hashDeRelleno());
  if (!fila || !coincide) throw credencialesMal;
  if (fila.estado === "desactivada") {
    throw new ErrorHttp(403, "Esta cuenta está desactivada. Contacta al docente.");
  }
  const usuario = aPublico(fila);
  return { token: firmarSesion({ sub: usuario.id, rol: usuario.rol }), usuario };
}

/** En la base de datos solo se guarda el hash del token, nunca el token mismo. */
function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * HU-03. Genera un enlace de un solo uso y lo envía al correo. Si la cuenta no
 * existe o está desactivada no hace nada, sin avisar: la respuesta de la API es
 * la misma en todos los casos para no revelar qué correos están registrados.
 */
export function solicitarRecuperacion(correoUsuario: string): void {
  const fila = db()
    .prepare("SELECT id, nombre, correo, estado FROM usuario WHERE correo = ?")
    .get(correoUsuario) as Pick<FilaUsuario, "id" | "nombre" | "correo" | "estado"> | undefined;
  if (!fila || fila.estado === "desactivada") return;

  const token = crypto.randomBytes(32).toString("base64url");
  db().transaction(() => {
    // Un enlace nuevo deja sin efecto los anteriores que no se hayan usado.
    db()
      .prepare("UPDATE token_recuperacion SET usado_en = datetime('now') WHERE usuario_id = ? AND usado_en IS NULL")
      .run(fila.id);
    db()
      .prepare("INSERT INTO token_recuperacion (usuario_id, token_hash, expira_en) VALUES (?, ?, datetime('now', ?))")
      .run(fila.id, hashToken(token), `+${config.recuperacionMinutos} minutes`);
  })();

  const enlace = `${config.origenCliente}/restablecer?token=${token}`;
  correo.enviar({
    para: fila.correo,
    asunto: "Recuperación de contraseña",
    texto:
      `Hola, ${fila.nombre}.\n\nPara definir una contraseña nueva, abre este enlace:\n${enlace}\n\n` +
      `El enlace vence en ${config.recuperacionMinutos} minutos y sirve una sola vez. ` +
      "Si no pediste recuperar tu contraseña, ignora este mensaje.",
  });
}

/** HU-03. Define la contraseña nueva si el enlace existe, no se ha usado y no ha vencido. */
export function restablecerContrasena(datos: RestablecerEntrada): void {
  const fila = db()
    .prepare(
      `SELECT t.id, t.usuario_id FROM token_recuperacion t JOIN usuario u ON u.id = t.usuario_id
       WHERE t.token_hash = ? AND t.usado_en IS NULL AND t.expira_en > datetime('now') AND u.estado = 'activa'`,
    )
    .get(hashToken(datos.token)) as { id: number; usuario_id: number } | undefined;
  if (!fila) {
    throw new ErrorHttp(400, "El enlace no es válido o ya venció.");
  }
  const hash = bcrypt.hashSync(datos.contrasena, 10);
  db().transaction(() => {
    db().prepare("UPDATE usuario SET contrasena_hash = ? WHERE id = ?").run(hash, fila.usuario_id);
    db()
      .prepare("UPDATE token_recuperacion SET usado_en = datetime('now') WHERE usuario_id = ? AND usado_en IS NULL")
      .run(fila.usuario_id);
  })();
}

export function buscarPorId(id: number): UsuarioPublico | null {
  const fila = db().prepare(`SELECT ${COLUMNAS_PUBLICAS} FROM usuario WHERE id = ?`).get(id) as
    | FilaUsuario
    | undefined;
  return fila ? aPublico(fila) : null;
}
