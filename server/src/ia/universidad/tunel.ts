import crypto from "node:crypto";
import net from "node:net";
import { Client } from "ssh2";
import type { ExtremoSsh } from "../../config.js";

/**
 * Túnel al equipo con GPU de la universidad. El modelo escucha solo en el
 * 127.0.0.1 del equipo, así que se llega a él por SSH, como `ssh -L ...`.
 * Dentro de la red universitaria la conexión va directo al equipo; desde
 * fuera, el equipo no es accesible y se pasa por un servidor de salto, como
 * `ssh -J salto destino -L ...`.
 *
 * El servidor de la plataforma escucha en un puerto local de 127.0.0.1 y
 * reenvía cada conexión, por SSH, al puerto del modelo en el equipo. Así el adaptador habla con una dirección local como si el modelo
 * corriera aquí. Si la conexión se cae, se reintenta con espera creciente;
 * mientras tanto, las conexiones locales se cierran de inmediato y la
 * solicitud falla con un motivo claro en vez de quedar colgada.
 */

export type EstadoTunel = "detenido" | "conectando" | "conectado" | "caido";

export interface OpcionesTunel {
  /** Servidor de salto, solo si el equipo no es accesible directamente. */
  salto: ExtremoSsh | null;
  destino: ExtremoSsh;
  /** Clave privada SSH, la misma para el salto y el equipo. */
  clave: string;
  /**
   * Huellas SHA256 de la clave de host ED25519 de cada equipo, en el orden en
   * que se conectan: la del salto (si hay) y la del destino, siempre la última.
   */
  huellas: string[];
  /** Puerto del modelo en el equipo de destino, en su 127.0.0.1. */
  puertoRemoto: number;
  /** Espera máxima entre reintentos. */
  reintentoMaxMs?: number;
  registrar?: (mensaje: string) => void;
}

/** La huella de una clave de host en el mismo formato que muestra `ssh-keygen -lf`. */
export function huellaSha256(claveHost: Buffer): string {
  return `SHA256:${crypto.createHash("sha256").update(claveHost).digest("base64").replace(/=+$/, "")}`;
}

const REINTENTO_INICIAL_MS = 1000;

export class Tunel {
  estado: EstadoTunel = "detenido";
  private servidor: net.Server | null = null;
  private puerto: number | null = null;
  private salto: Client | null = null;
  private destino: Client | null = null;
  private espera = REINTENTO_INICIAL_MS;
  private reintento: NodeJS.Timeout | null = null;

  constructor(private readonly opciones: OpcionesTunel) {}

  /** Dirección local del túnel, solo mientras está conectado. */
  get puertoLocal(): number | null {
    return this.estado === "conectado" ? this.puerto : null;
  }

  async iniciar(): Promise<void> {
    if (this.servidor) return;
    const servidor = net.createServer((socket) => this.reenviar(socket));
    this.servidor = servidor;
    await new Promise<void>((resolver, rechazar) => {
      servidor.once("error", rechazar);
      servidor.listen(0, "127.0.0.1", () => resolver());
    });
    this.puerto = (servidor.address() as net.AddressInfo).port;
    this.conectar();
  }

  async detener(): Promise<void> {
    this.estado = "detenido";
    if (this.reintento) clearTimeout(this.reintento);
    this.reintento = null;
    this.cerrarConexiones();
    const servidor = this.servidor;
    this.servidor = null;
    if (servidor) await new Promise<void>((resolver) => servidor.close(() => resolver()));
  }

  /** Espera a que el túnel quede conectado, o falla pasado el plazo. Para las pruebas y el arranque. */
  async esperarConexion(plazoMs: number): Promise<void> {
    const limite = Date.now() + plazoMs;
    while (this.estado !== "conectado") {
      if (Date.now() > limite) throw new Error(`El túnel no se conectó en ${plazoMs} ms (estado: ${this.estado}).`);
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  private registrar(mensaje: string) {
    this.opciones.registrar?.(`[ia] túnel a la universidad: ${mensaje}`);
  }

  private verificador(huella: string, equipo: string) {
    return (claveHost: Buffer) => {
      const recibida = huellaSha256(claveHost);
      if (recibida === huella) return true;
      this.registrar(`la huella de ${equipo} no coincide (${recibida}); se rechaza la conexión`);
      return false;
    };
  }

  private cerrarConexiones() {
    const { salto, destino } = this;
    this.salto = null;
    this.destino = null;
    destino?.end();
    salto?.end();
  }

  private conectar() {
    const { salto: extremoSalto, destino: extremoDestino, clave, huellas, puertoRemoto } = this.opciones;
    this.estado = "conectando";
    const salto = extremoSalto ? new Client() : null;
    const destino = new Client();
    this.salto = salto;
    this.destino = destino;

    // Una sola caída por intento: error y close llegan los dos, y de ambos clientes.
    let caido = false;
    const caer = (motivo: string) => {
      if (caido) return;
      caido = true;
      if (this.destino === destino) this.cerrarConexiones();
      else {
        destino.end();
        salto?.end();
      }
      if (this.estado === "detenido") return;
      this.estado = "caido";
      this.registrar(`${motivo}; nuevo intento en ${Math.round(this.espera / 1000)} s`);
      this.reintento = setTimeout(() => {
        this.reintento = null;
        if (this.estado !== "detenido") this.conectar();
      }, this.espera);
      this.espera = Math.min(this.espera * 2, this.opciones.reintentoMaxMs ?? 60_000);
    };

    // Solo claves de host ED25519: así cada equipo tiene una única huella que comparar.
    const comunes = {
      privateKey: clave,
      readyTimeout: 20_000,
      keepaliveInterval: 30_000,
      keepaliveCountMax: 3,
      algorithms: { serverHostKey: ["ssh-ed25519" as const] },
    };
    destino.on("error", (e) => caer(`error en el equipo (${e.message})`));
    destino.on("close", () => caer("se cerró la conexión con el equipo"));

    const verificaEquipo = this.verificador(huellas[huellas.length - 1]!, "el equipo");

    destino.on("ready", () => {
      if (caido) return;
      this.estado = "conectado";
      this.espera = REINTENTO_INICIAL_MS;
      this.registrar(`conectado (puerto ${puertoRemoto} del equipo en 127.0.0.1:${this.puerto})`);
    });

    if (!salto || !extremoSalto) {
      destino.connect({
        ...comunes,
        host: extremoDestino.host,
        port: extremoDestino.puerto,
        username: extremoDestino.usuario,
        hostVerifier: verificaEquipo,
      });
      return;
    }

    salto.on("error", (e) => caer(`error en el salto (${e.message})`));
    salto.on("close", () => caer("se cerró la conexión con el salto"));
    salto.on("ready", () => {
      salto.forwardOut("127.0.0.1", 0, extremoDestino.host, extremoDestino.puerto, (error, canal) => {
        if (error) return caer(`el salto no llegó al equipo (${error.message})`);
        destino.connect({ ...comunes, sock: canal, username: extremoDestino.usuario, hostVerifier: verificaEquipo });
      });
    });
    salto.connect({
      ...comunes,
      host: extremoSalto.host,
      port: extremoSalto.puerto,
      username: extremoSalto.usuario,
      hostVerifier: this.verificador(huellas[0]!, "el salto"),
    });
  }

  /** Lleva una conexión local al puerto del modelo en el equipo. */
  private reenviar(socket: net.Socket) {
    socket.on("error", () => socket.destroy());
    const destino = this.destino;
    if (this.estado !== "conectado" || !destino) return socket.destroy();
    destino.forwardOut("127.0.0.1", socket.remotePort ?? 0, "127.0.0.1", this.opciones.puertoRemoto, (error, canal) => {
      if (error) return socket.destroy();
      canal.on("error", () => socket.destroy());
      canal.on("close", () => socket.destroy());
      socket.on("close", () => canal.close());
      socket.pipe(canal).pipe(socket);
    });
  }
}
