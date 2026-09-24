import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.dirname(fileURLToPath(import.meta.url));
const esPrueba = process.env.NODE_ENV === "test";

function requerido(nombre: string, porDefecto?: string): string {
  const valor = process.env[nombre] ?? porDefecto;
  if (valor === undefined || valor === "") {
    throw new Error(`Falta la variable de entorno ${nombre}. Revisa server/.env (hay un ejemplo en .env.example).`);
  }
  return valor;
}

const secretoDev = "solo-para-desarrollo-cambiar-en-env";

export const config = {
  esPrueba,
  puerto: Number(process.env.PUERTO ?? 3000),
  origenCliente: process.env.ORIGEN_CLIENTE ?? "http://localhost:5173",
  dbRuta:
    process.env.DB_RUTA === ":memory:"
      ? ":memory:"
      : path.resolve(raiz, "..", process.env.DB_RUTA ?? "./data/plataforma.db"),
  jwtSecreto: requerido("JWT_SECRETO", esPrueba ? undefined : secretoDev),
  jwtHoras: Number(process.env.JWT_HORAS ?? 8),
  recuperacionMinutos: Number(process.env.RECUPERACION_MINUTOS ?? 60),
  docente: {
    nombre: requerido("DOCENTE_NOMBRE", "Docente"),
    correo: requerido("DOCENTE_CORREO", "docente@localhost").toLowerCase(),
    contrasena: requerido("DOCENTE_CONTRASENA", "CambiarEsta123"),
  },
};

if (!esPrueba && config.jwtSecreto === secretoDev) {
  console.warn("[aviso] JWT_SECRETO no está definido; se usa un valor de desarrollo. No desplegar así.");
}
