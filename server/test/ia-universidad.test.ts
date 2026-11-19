import http from "node:http";
import net from "node:net";
import type { AddressInfo } from "node:net";
import { SIN_ACCESO, accesoEnUso, nombreDeProveedor, type AccesoIA } from "@der/shared";
import { Server, utils, type Connection } from "ssh2";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "../src/app.js";
import { config, type ConfigUniversidad } from "../src/config.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { crearAdaptadorCompatible } from "../src/ia/adaptadores/compatibleOpenAI.js";
import type { RespuestaIA } from "../src/ia/adaptadores/tipos.js";
import { ErrorIA } from "../src/ia/errores.js";
import { adaptadores } from "../src/ia/proveedores.js";
import { Cola } from "../src/ia/universidad/cola.js";
import { huellaSha256, Tunel } from "../src/ia/universidad/tunel.js";
import { grupoCon, idDe } from "./ayudantes.js";

/*
 * Modelo por defecto de la plataforma, servido desde el equipo con GPU de la
 * universidad: se usa cuando la cuenta no conectó una clave propia (HU-18) y
 * atiende la retroalimentación (HU-19) con turnos para no saturar el equipo.
 */

const UNIVERSIDAD: ConfigUniversidad = {
  modelo: "gemma4:31b",
  // Un puerto donde no escucha nadie: la conexión se rechaza al instante.
  url: "http://127.0.0.1:9/v1",
  ssh: null,
  imagenes: false,
  razonamiento: true,
  simultaneas: 2,
  enEspera: 40,
  esperaMs: 120_000,
};

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const CLAVE = "sk-or-v1-claveDePruebaRetroalimentacion0123";

const atributo = (id: string, nombre: string, clave = "ninguna") => ({ id, tipo: "atributo", nombre, x: 0, y: 0, clave, multivaluado: false, derivado: false, compuesto: false });
const REFERENCIA = {
  version: 1,
  nodos: [{ id: "r1", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false }, atributo("r2", "rut", "clave")],
  aristas: [{ id: "r3", tipo: "pertenencia", duenio: "r1", atributo: "r2" }],
};
const SOLUCION = {
  version: 1,
  nodos: [{ id: "e1", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false }, atributo("a1", "rut", "clave")],
  aristas: [{ id: "p1", tipo: "pertenencia", duenio: "e1", atributo: "a1" }],
};
const RESPUESTA: RespuestaIA = {
  texto: JSON.stringify({ resumen: "Vas bien.", observaciones: [{ tipo: "acierto", aspecto: "entidad", pista: "Socio está bien.", elementos: ["E1"] }] }),
  modelo: "gemma4:31b",
  tokensEntrada: 800,
  tokensSalida: 100,
  cortada: false,
};

let app: ReturnType<typeof crearApp>;
let token: string;
let solucionId: number;

const con = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
const pedirRetro = () => con(request(app).post(`/api/retroalimentacion/${solucionId}`));

describe("HU-18 modelo por defecto de la universidad", () => {
  beforeEach(async () => {
    asegurarDocente(db());
    app = crearApp();
    await request(app).post("/api/auth/registro").send(camila);
    token = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    const ejercicioId = Number(
      db()
        .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES ('Biblioteca', 'Una biblioteca registra a sus socios por su RUT.', 'basico', ?, 'publicado')")
        .run(JSON.stringify(REFERENCIA)).lastInsertRowid,
    );
    grupoCon([idDe(camila.correo)], [ejercicioId]);
    solucionId = (await con(request(app).post(`/api/resolucion/${ejercicioId}`))).body.diagrama.id;
    await con(request(app).put(`/api/diagramas/${solucionId}`)).send({ contenido: SOLUCION });
    config.universidad = { ...UNIVERSIDAD };
  });
  afterEach(() => {
    config.universidad = null;
    vi.restoreAllMocks();
    cerrarDb();
  });

  it("informa el modelo por defecto a quien no tiene clave propia", async () => {
    const r = await con(request(app).get("/api/acceso-ia"));
    expect(r.body.acceso).toMatchObject({ estado: "sin-configurar", porDefecto: { modelo: "gemma4:31b", imagenes: false, disponible: true } });
  });

  it("no ofrece modelo por defecto si el servidor no lo configura", async () => {
    config.universidad = null;
    const r = await con(request(app).get("/api/acceso-ia"));
    expect(r.body.acceso.porDefecto).toBeNull();
  });

  it("sin clave maestra queda deshabilitado, como el resto de la IA", async () => {
    const claveMaestra = config.iaClaveMaestra;
    config.iaClaveMaestra = null;
    try {
      const r = await con(request(app).get("/api/acceso-ia"));
      expect(r.body.acceso.porDefecto).toBeNull();
    } finally {
      config.iaClaveMaestra = claveMaestra;
    }
  });

  it("sin clave propia, la retroalimentación la atiende el modelo de la universidad y queda registrado", async () => {
    const generar = vi.spyOn(adaptadores.universidad, "generar").mockResolvedValue(RESPUESTA);
    const r = await pedirRetro();
    expect(r.status).toBe(201);
    expect(generar).toHaveBeenCalledWith("", "gemma4:31b", expect.anything(), expect.anything());
    expect(r.body.retroalimentacion).toMatchObject({ proveedor: "universidad", modelo: "gemma4:31b" });
  });

  it("con clave propia se usa el proveedor del usuario, no el de la universidad", async () => {
    vi.spyOn(adaptadores.openrouter, "listarModelos").mockResolvedValue([{ id: "meta/llama:free", nombre: "Llama", gratuito: true, imagenes: false }]);
    await con(request(app).put("/api/acceso-ia")).send({ proveedor: "openrouter", clave: CLAVE, modelo: "meta/llama:free" });
    const propio = vi.spyOn(adaptadores.openrouter, "generar").mockResolvedValue({ ...RESPUESTA, modelo: "meta/llama:free" });
    const universidad = vi.spyOn(adaptadores.universidad, "generar");
    expect((await pedirRetro()).status).toBe(201);
    expect(propio).toHaveBeenCalledOnce();
    expect(universidad).not.toHaveBeenCalled();
  });

  it("una clave guardada que ya no se puede leer no cae al modelo de la universidad", async () => {
    db().prepare("UPDATE usuario SET ia_proveedor = 'openrouter', ia_modelo = 'x', ia_clave_cifrada = 'dañada', ia_clave_sufijo = '0123' WHERE correo = ?").run(camila.correo);
    const universidad = vi.spyOn(adaptadores.universidad, "generar");
    const r = await pedirRetro();
    expect(r.body.codigo).toBe("acceso-ilegible");
    expect(universidad).not.toHaveBeenCalled();
  });

  it("si el equipo no responde, falla con su propio motivo y deja constancia del intento", async () => {
    const r = await pedirRetro();
    expect(r.status).toBe(503);
    expect(r.body.codigo).toBe("universidad-no-disponible");
    const intento = db().prepare("SELECT proveedor, codigo FROM retroalimentacion_intento").get();
    expect(intento).toEqual({ proveedor: "universidad", codigo: "universidad-no-disponible" });
  });

  it("con el túnel caído no intenta conectarse y lo informa como no disponible", async () => {
    config.universidad = { ...UNIVERSIDAD, url: null, ssh: {} as NonNullable<ConfigUniversidad["ssh"]> };
    const acceso = await con(request(app).get("/api/acceso-ia"));
    expect(acceso.body.acceso.porDefecto.disponible).toBe(false);
    const r = await pedirRetro();
    expect(r.body.codigo).toBe("universidad-no-disponible");
  });
});

describe("HU-18 qué acceso se usa", () => {
  const porDefecto = { modelo: "gemma4:31b", imagenes: false, disponible: true };
  const propio: AccesoIA = { ...SIN_ACCESO, estado: "listo", proveedor: "gemini", modelo: "gemini-flash-latest", sufijo: "abcd", imagenes: true, porDefecto };

  it("la clave propia manda sobre el modelo de la universidad", () => {
    expect(accesoEnUso(propio)).toMatchObject({ origen: "propio", nombre: "Google Gemini", modelo: "gemini-flash-latest" });
  });

  it("sin clave propia se usa el de la universidad, si el servidor lo ofrece", () => {
    expect(accesoEnUso({ ...SIN_ACCESO, porDefecto })).toMatchObject({ origen: "universidad", nombre: "Modelo de la universidad", modelo: "gemma4:31b" });
    expect(accesoEnUso(SIN_ACCESO)).toBeNull();
  });

  it("con una clave ilegible no se usa ninguno", () => {
    expect(accesoEnUso({ ...SIN_ACCESO, estado: "ilegible", porDefecto })).toBeNull();
  });

  it("nombra al modelo de la universidad en el historial", () => {
    expect(nombreDeProveedor("universidad")).toBe("Modelo de la universidad");
    expect(nombreDeProveedor("anthropic")).toBe("Anthropic");
  });
});

describe("HU-19 razonamiento del modelo de la universidad", () => {
  afterEach(() => {
    config.universidad = null;
  });

  /** Pide una retroalimentación al adaptador y devuelve el cuerpo que llegó al servidor del modelo. */
  async function cuerpoEnviado(razonamiento: boolean): Promise<Record<string, unknown>> {
    config.universidad = { ...UNIVERSIDAD, razonamiento };
    let cuerpo: Record<string, unknown> = {};
    const fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      cuerpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const respuesta = { id: "x", object: "chat.completion", created: 0, model: "gemma4:26b", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "{}" } }] };
      return new Response(JSON.stringify(respuesta), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof globalThis.fetch;
    await crearAdaptadorCompatible("universidad", { fetch }).generar("", "gemma4:26b", { sistema: "s", mensaje: "m", maxTokens: 8000 });
    return cuerpo;
  }

  it("con IA_UNIVERSIDAD_RAZONAMIENTO=0 pide responder sin razonar", async () => {
    expect(await cuerpoEnviado(false)).toMatchObject({ model: "gemma4:26b", reasoning_effort: "none" });
  });

  it("por defecto deja que el modelo razone como viene configurado", async () => {
    expect(await cuerpoEnviado(true)).not.toHaveProperty("reasoning_effort");
  });
});

describe("HU-19 turnos del modelo de la universidad", () => {
  const pendiente = () => {
    let terminar!: () => void;
    const promesa = new Promise<string>((r) => (terminar = () => r("hecho")));
    return { promesa, terminar };
  };

  it("atiende un número fijo a la vez y las demás esperan en orden", async () => {
    const cola = new Cola(2, 10, 10_000);
    const tareas = [pendiente(), pendiente(), pendiente()];
    const orden: number[] = [];
    const resultados = tareas.map((t, i) => cola.ejecutar(() => t.promesa.then((v) => (orden.push(i), v))));
    await Promise.resolve();
    expect(cola.carga).toEqual({ activas: 2, enEspera: 1 });
    tareas[1]!.terminar();
    await resultados[1];
    await new Promise((r) => setImmediate(r));
    expect(cola.carga).toEqual({ activas: 2, enEspera: 0 });
    tareas[0]!.terminar();
    tareas[2]!.terminar();
    await Promise.all(resultados);
    expect(orden).toEqual([1, 0, 2]);
    expect(cola.carga).toEqual({ activas: 0, enEspera: 0 });
  });

  it("rechaza de inmediato cuando ya esperan demasiadas", async () => {
    const cola = new Cola(1, 1, 10_000);
    const bloqueo = pendiente();
    void cola.ejecutar(() => bloqueo.promesa);
    void cola.ejecutar(async () => "segunda");
    await expect(cola.ejecutar(async () => "tercera")).rejects.toMatchObject({ codigoIA: "universidad-ocupada" });
    bloqueo.terminar();
  });

  it("rechaza la que espera más del plazo, sin quitarle el lugar a otras", async () => {
    const cola = new Cola(1, 5, 30);
    const bloqueo = pendiente();
    void cola.ejecutar(() => bloqueo.promesa);
    await expect(cola.ejecutar(async () => "tarde")).rejects.toBeInstanceOf(ErrorIA);
    expect(cola.carga).toEqual({ activas: 1, enEspera: 0 });
    bloqueo.terminar();
  });

  it("si el estudiante cancela mientras espera, sale de la fila", async () => {
    const cola = new Cola(1, 5, 10_000);
    const bloqueo = pendiente();
    void cola.ejecutar(() => bloqueo.promesa);
    const control = new AbortController();
    const espera = cola.ejecutar(async () => "no llega", control.signal);
    control.abort();
    await expect(espera).rejects.toMatchObject({ codigoIA: "cancelada" });
    expect(cola.carga.enEspera).toBe(0);
    bloqueo.terminar();
  });
});

/**
 * Dos servidores SSH en este proceso hacen de salto y de equipo con GPU, y un
 * servidor HTTP hace de modelo. Así se prueban la conexión directa y el doble
 * salto completo sin salir de la máquina.
 */
describe("HU-19 túnel SSH al equipo de la universidad", () => {
  const usuario = utils.generateKeyPairSync("ed25519");
  const hostSalto = utils.generateKeyPairSync("ed25519");
  const hostEquipo = utils.generateKeyPairSync("ed25519");
  const publicaUsuario = utils.parseKey(usuario.public);
  const huella = (k: { public: string }) => {
    const clave = utils.parseKey(k.public);
    if (clave instanceof Error) throw clave;
    return huellaSha256(clave.getPublicSSH());
  };

  const cerrables: Array<() => Promise<void> | void> = [];
  afterEach(async () => {
    while (cerrables.length) await cerrables.pop()!();
  });

  async function escuchar(servidor: net.Server | http.Server): Promise<number> {
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", () => r()));
    return (servidor.address() as AddressInfo).port;
  }

  /** Un servidor SSH que solo acepta la clave del usuario y reenvía las conexiones que le piden. */
  async function servidorSsh(hostKey: string, conexiones: Connection[] = []): Promise<number> {
    const servidor = new Server({ hostKeys: [hostKey] }, (cliente) => {
      conexiones.push(cliente);
      cliente.on("authentication", (ctx) => {
        if (publicaUsuario instanceof Error || ctx.method !== "publickey") return ctx.reject(["publickey"]);
        if (!ctx.key.data.equals(publicaUsuario.getPublicSSH())) return ctx.reject();
        if (ctx.signature && !publicaUsuario.verify(ctx.blob!, ctx.signature, ctx.hashAlgo)) return ctx.reject();
        ctx.accept();
      });
      cliente.on("ready", () => {
        cliente.on("tcpip", (aceptar, rechazar, info) => {
          const socket = net.connect(info.destPort, info.destIP);
          socket.once("error", () => rechazar());
          socket.once("connect", () => {
            const canal = aceptar();
            socket.pipe(canal).pipe(socket);
          });
        });
      });
      cliente.on("error", () => undefined);
    });
    cerrables.push(() => new Promise((r) => servidor.close(() => r())));
    return escuchar(servidor);
  }

  async function montar() {
    const modelo = http.createServer((_req, res) => res.end("respuesta del modelo"));
    const puertoModelo = await escuchar(modelo);
    cerrables.push(() => new Promise((r) => modelo.close(() => r())));
    const conexionesSalto: Connection[] = [];
    const puertoSalto = await servidorSsh(hostSalto.private, conexionesSalto);
    const puertoEquipo = await servidorSsh(hostEquipo.private);
    return { puertoModelo, puertoSalto, puertoEquipo, conexionesSalto };
  }

  function tunel(p: { puertoModelo: number; puertoSalto: number | null; puertoEquipo: number }, huellas: string[]) {
    const t = new Tunel({
      salto: p.puertoSalto === null ? null : { usuario: "fbessolo20", host: "127.0.0.1", puerto: p.puertoSalto },
      destino: { usuario: "alumno03", host: "127.0.0.1", puerto: p.puertoEquipo },
      clave: usuario.private,
      huellas,
      puertoRemoto: p.puertoModelo,
      reintentoMaxMs: 50,
    });
    cerrables.push(() => t.detener());
    return t;
  }

  it("dentro de la red de la universidad va directo al equipo, sin salto", async () => {
    const puertos = await montar();
    const t = tunel({ ...puertos, puertoSalto: null }, [huella(hostEquipo)]);
    await t.iniciar();
    await t.esperarConexion(5000);
    const respuesta = await fetch(`http://127.0.0.1:${t.puertoLocal}/v1/models`);
    expect(await respuesta.text()).toBe("respuesta del modelo");
    expect(puertos.conexionesSalto).toHaveLength(0);
  });

  it("sin salto, tampoco se conecta si la huella del equipo no es la esperada", async () => {
    const puertos = await montar();
    const t = tunel({ ...puertos, puertoSalto: null }, [huella(hostSalto)]);
    await t.iniciar();
    await expect(t.esperarConexion(800)).rejects.toThrow();
    expect(t.puertoLocal).toBeNull();
  });

  it("lleva las peticiones locales al modelo por el doble salto", async () => {
    const puertos = await montar();
    const t = tunel(puertos, [huella(hostSalto), huella(hostEquipo)]);
    await t.iniciar();
    await t.esperarConexion(5000);
    const respuesta = await fetch(`http://127.0.0.1:${t.puertoLocal}/v1/models`);
    expect(await respuesta.text()).toBe("respuesta del modelo");
  });

  it("no se conecta si la huella de un equipo no es la esperada", async () => {
    const puertos = await montar();
    const t = tunel(puertos, [huella(hostSalto), huella(hostSalto)]);
    await t.iniciar();
    await expect(t.esperarConexion(800)).rejects.toThrow();
    expect(t.puertoLocal).toBeNull();
  });

  it("se reconecta solo si se corta la conexión", async () => {
    const puertos = await montar();
    const t = tunel(puertos, [huella(hostSalto), huella(hostEquipo)]);
    await t.iniciar();
    await t.esperarConexion(5000);
    for (const c of puertos.conexionesSalto) c.end();
    await vi.waitFor(() => expect(t.estado).not.toBe("conectado"));
    await t.esperarConexion(5000);
    const respuesta = await fetch(`http://127.0.0.1:${t.puertoLocal}/v1/models`);
    expect(await respuesta.text()).toBe("respuesta del modelo");
  });
});
