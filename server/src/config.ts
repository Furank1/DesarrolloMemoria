import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.dirname(fileURLToPath(import.meta.url));
const esPrueba = process.env.NODE_ENV === "test";
const esProduccion = process.env.NODE_ENV === "production";

function requerido(nombre: string, porDefecto?: string): string {
  const valor = process.env[nombre] ?? porDefecto;
  if (valor === undefined || valor === "") {
    throw new Error(
      `Falta la variable de entorno ${nombre}. Revisa server/.env (hay un ejemplo en .env.example) o las variables del servicio desplegado.`,
    );
  }
  return valor;
}

/** Valor por defecto que solo vale fuera de producción: desplegado, la variable es obligatoria. */
const soloDesarrollo = (valor: string) => (esProduccion ? undefined : valor);

const secretoDev = "solo-para-desarrollo-cambiar-en-env";

export const config = {
  esPrueba,
  esProduccion,
  // PORT es la variable que inyectan los servicios de alojamiento.
  puerto: Number(process.env.PUERTO ?? process.env.PORT ?? 3000),
  origenCliente: process.env.ORIGEN_CLIENTE ?? "http://localhost:5173",
  dbRuta:
    process.env.DB_RUTA === ":memory:"
      ? ":memory:"
      : path.resolve(raiz, "..", process.env.DB_RUTA ?? "./data/plataforma.db"),
  // En producción el servidor también entrega el cliente compilado (npm run build -w client).
  clienteDist: esProduccion ? path.resolve(raiz, "../../client/dist") : null,
  jwtSecreto: requerido("JWT_SECRETO", esPrueba ? undefined : soloDesarrollo(secretoDev)),
  jwtHoras: Number(process.env.JWT_HORAS ?? 8),
  recuperacionMinutos: Number(process.env.RECUPERACION_MINUTOS ?? 60),
  docente: {
    nombre: requerido("DOCENTE_NOMBRE", "Docente"),
    correo: requerido("DOCENTE_CORREO", soloDesarrollo("docente@localhost")).toLowerCase(),
    contrasena: requerido("DOCENTE_CONTRASENA", soloDesarrollo("CambiarEsta123")),
  },
};

if (!esPrueba && config.jwtSecreto === secretoDev) {
  console.warn("[aviso] JWT_SECRETO no está definido; se usa un valor de desarrollo. No desplegar así.");
}
