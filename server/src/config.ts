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

/** Un extremo SSH escrito como usuario@host o usuario@host:puerto. */
export interface ExtremoSsh {
  usuario: string;
  host: string;
  puerto: number;
}

function leerExtremo(nombre: string, texto: string): ExtremoSsh {
  const m = /^([^@\s]+)@([^:\s]+)(?::(\d+))?$/.exec(texto.trim());
  if (!m) throw new Error(`${nombre} debe tener la forma usuario@host o usuario@host:puerto.`);
  return { usuario: m[1]!, host: m[2]!, puerto: Number(m[3] ?? 22) };
}

const entero = (nombre: string, porDefecto: number) => {
  const valor = Number(process.env[nombre] ?? porDefecto);
  if (!Number.isInteger(valor) || valor < 1) throw new Error(`${nombre} debe ser un número entero mayor que cero.`);
  return valor;
};

/**
 * Modelo por defecto de la plataforma, servido desde el equipo con GPU de la
 * universidad (Ollama o llama-server, con la API en el formato de OpenAI). Se
 * activa con IA_UNIVERSIDAD_MODELO. El servidor llega al equipo de una de dos
 * formas: con IA_UNIVERSIDAD_URL directa (en desarrollo, el túnel propio del
 * desarrollador) o abriendo él mismo un túnel SSH al equipo, con una clave
 * dedicada y la huella de cada equipo para no conectarse a un impostor. El
 * túnel va directo al equipo cuando el servidor está en la red de la
 * universidad; desde fuera, IA_UNIVERSIDAD_SALTO agrega un servidor de salto.
 */
function universidad() {
  const modelo = process.env.IA_UNIVERSIDAD_MODELO?.trim();
  if (!modelo) return null;
  const url = process.env.IA_UNIVERSIDAD_URL?.trim() || null;
  const destino = process.env.IA_UNIVERSIDAD_DESTINO?.trim();
  const salto = process.env.IA_UNIVERSIDAD_SALTO?.trim() || null;
  let ssh = null;
  if (salto && !destino) throw new Error("IA_UNIVERSIDAD_SALTO necesita IA_UNIVERSIDAD_DESTINO, el equipo al que se llega por el salto.");
  if (destino) {
    // Una huella por equipo, en el orden en que se conectan: la del salto (si hay) y la del equipo.
    const esperadas = salto ? 2 : 1;
    const huellas = requerido("IA_UNIVERSIDAD_HUELLAS").split(",").map((h) => h.trim());
    if (huellas.length !== esperadas || huellas.some((h) => !/^SHA256:[A-Za-z0-9+/]{43}$/.test(h))) {
      throw new Error(
        salto
          ? "IA_UNIVERSIDAD_HUELLAS debe tener dos huellas SHA256:..., la del salto y la del equipo, separadas por una coma."
          : "IA_UNIVERSIDAD_HUELLAS debe tener la huella SHA256:... del equipo (sin salto, una sola).",
      );
    }
    const clave = Buffer.from(requerido("IA_UNIVERSIDAD_CLAVE_SSH").trim(), "base64").toString("utf8");
    if (!clave.includes("PRIVATE KEY")) throw new Error("IA_UNIVERSIDAD_CLAVE_SSH debe ser la clave privada SSH en base64.");
    ssh = {
      salto: salto ? leerExtremo("IA_UNIVERSIDAD_SALTO", salto) : null,
      destino: leerExtremo("IA_UNIVERSIDAD_DESTINO", destino),
      clave,
      huellas,
      puertoRemoto: entero("IA_UNIVERSIDAD_PUERTO_REMOTO", 11503),
    };
  } else if (!url) {
    throw new Error("Con IA_UNIVERSIDAD_MODELO hay que definir IA_UNIVERSIDAD_URL o el túnel SSH (IA_UNIVERSIDAD_DESTINO y las demás).");
  }
  return {
    modelo,
    url,
    ssh,
    imagenes: process.env.IA_UNIVERSIDAD_IMAGENES === "1",
    /**
     * Con IA_UNIVERSIDAD_RAZONAMIENTO=0 se le pide al modelo que responda sin
     * razonar antes. Es una condición del experimento: con Gemma 4 26B y cuatro
     * solicitudes a la vez, razonando tardaba una mediana de 93 s (más que el
     * tiempo de espera) y sin razonar 9 s, sin una pérdida clara de detección.
     */
    razonamiento: process.env.IA_UNIVERSIDAD_RAZONAMIENTO?.trim() !== "0",
    /** Solicitudes que el equipo atiende a la vez; las demás esperan su turno. */
    simultaneas: entero("IA_UNIVERSIDAD_SIMULTANEAS", 2),
    /** Cuántas pueden esperar; pasado ese número, se rechaza de inmediato. */
    enEspera: entero("IA_UNIVERSIDAD_EN_ESPERA", 40),
    /** Cuánto puede esperar una solicitud su turno, en milisegundos. */
    esperaMs: entero("IA_UNIVERSIDAD_ESPERA_MS", 120_000),
  };
}

export type ConfigUniversidad = NonNullable<ReturnType<typeof universidad>>;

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
  /** Mutable a propósito: las pruebas lo activan con una dirección simulada. */
  universidad: esPrueba ? null : (universidad() as ConfigUniversidad | null),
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
