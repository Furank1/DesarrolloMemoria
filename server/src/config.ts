import "dotenv/config";
import crypto from "node:crypto";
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
// Clave maestra de desarrollo para cifrar las claves de IA. Desplegado, IA_CLAVE_MAESTRA es obligatoria.
const claveMaestraDev = crypto.createHash("sha256").update("der-ia-solo-para-desarrollo").digest("base64");

/**
 * Lee la clave maestra con la que se cifran las claves de IA de los usuarios
 * (HU-18): 32 bytes en base64. Se rechaza cualquier otro largo, y también un
 * texto con caracteres fuera de base64, que Node decodificaría sin avisar.
 */
export function leerClaveMaestra(texto: string): Buffer {
  const limpio = texto.trim();
  const bytes = Buffer.from(limpio, "base64");
  const sinRelleno = (t: string) => t.replace(/=+$/, "");
  if (bytes.length !== 32 || sinRelleno(bytes.toString("base64")) !== sinRelleno(limpio)) {
    throw new Error(
      "IA_CLAVE_MAESTRA debe ser una clave de 32 bytes en base64. Genera una con: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  }
  return bytes;
}

function claveMaestra(): Buffer | null {
  const valor = process.env.IA_CLAVE_MAESTRA;
  if (valor) return leerClaveMaestra(valor);
  if (esPrueba) return leerClaveMaestra(requerido("IA_CLAVE_MAESTRA"));
  if (esProduccion) return null;
  return leerClaveMaestra(claveMaestraDev);
}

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
  /**
   * Clave con que se cifran las claves de IA de los usuarios. Si cambia, las
   * guardadas quedan ilegibles. Desplegado y sin la variable, es null: el acceso
   * a IA queda deshabilitado (nunca se usa una clave por defecto), pero el resto
   * de la plataforma sigue funcionando.
   */
  iaClaveMaestra: claveMaestra(),
  /** Tiempo máximo de espera de una respuesta del proveedor de IA, en milisegundos. */
  iaTiempoEsperaMs: Number(process.env.IA_TIEMPO_ESPERA_MS ?? 90_000),
  docente: {
    nombre: requerido("DOCENTE_NOMBRE", "Docente"),
    correo: requerido("DOCENTE_CORREO", soloDesarrollo("docente@localhost")).toLowerCase(),
    contrasena: requerido("DOCENTE_CONTRASENA", soloDesarrollo("CambiarEsta123")),
  },
};

if (!esPrueba && config.jwtSecreto === secretoDev) {
  console.warn("[aviso] JWT_SECRETO no está definido; se usa un valor de desarrollo. No desplegar así.");
}
if (!esPrueba && !process.env.IA_CLAVE_MAESTRA) {
  console.warn(
    esProduccion
      ? "[aviso] IA_CLAVE_MAESTRA no está definida: el acceso a IA queda deshabilitado hasta definirla."
      : "[aviso] IA_CLAVE_MAESTRA no está definida; se usa una clave de desarrollo. No desplegar así.",
  );
}
