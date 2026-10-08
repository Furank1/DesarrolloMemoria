import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "../src/app.js";
import { config } from "../src/config.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { manejadorErrores } from "../src/errores.js";
import { ErrorIA } from "../src/ia/errores.js";
import { adaptadores } from "../src/ia/proveedores.js";
import { crearRutasAccesoIA } from "../src/ia/rutas.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const tomas = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };

const CLAVE = "sk-or-v1-claveSecretaDePrueba0123456789wxyz";
const CATALOGO = [
  { id: "meta-llama/llama-3.3-70b-instruct:free", nombre: "Llama 3.3 70B", gratuito: true, imagenes: false },
  { id: "google/gemini-2.5-flash", nombre: "Gemini 2.5 Flash", gratuito: false, imagenes: true },
];

let app: ReturnType<typeof crearApp>;
let tokenCamila: string;
let tokenTomas: string;

async function entrar(cuenta: typeof camila): Promise<string> {
  await request(app).post("/api/auth/registro").send(cuenta);
  return (await request(app).post("/api/auth/login").send({ correo: cuenta.correo, contrasena: cuenta.contrasena })).body.token;
}

function como(token: string, metodo: "get" | "post" | "put" | "delete", ruta = "") {
  return request(app)[metodo](`/api/acceso-ia${ruta}`).set("Authorization", `Bearer ${token}`);
}

async function configurar(token = tokenCamila) {
  return como(token, "put").send({ proveedor: "openrouter", clave: CLAVE, modelo: CATALOGO[0]!.id });
}

let listar: ReturnType<typeof vi.spyOn>;
let generar: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenCamila = await entrar(camila);
  tokenTomas = await entrar(tomas);
  listar = vi.spyOn(adaptadores.openrouter, "listarModelos").mockResolvedValue(CATALOGO);
  generar = vi.spyOn(adaptadores.openrouter, "generar").mockResolvedValue({
    texto: "OK",
    modelo: CATALOGO[0]!.id,
    tokensEntrada: 10,
    tokensSalida: 1,
    cortada: false,
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  cerrarDb();
});

describe("HU-18 acceso a IA", () => {
  it("exige sesión y parte sin configurar", async () => {
    expect((await request(app).get("/api/acceso-ia")).status).toBe(401);
    const r = await como(tokenCamila, "get");
    expect(r.status).toBe(200);
    expect(r.body.acceso).toMatchObject({ estado: "sin-configurar", proveedor: null, sufijo: null });
  });

  it("valida una clave nueva listando los modelos, sin guardarla", async () => {
    const r = await como(tokenCamila, "post", "/modelos").send({ proveedor: "openrouter", clave: CLAVE });
    expect(r.status).toBe(200);
    expect(r.body.modelos).toHaveLength(2);
    expect(listar).toHaveBeenCalledWith(CLAVE);
    expect((await como(tokenCamila, "get")).body.acceso.estado).toBe("sin-configurar");
  });

  it("guarda la clave cifrada y nunca la devuelve", async () => {
    const r = await configurar();
    expect(r.status).toBe(200);
    expect(r.body.acceso).toMatchObject({ estado: "listo", proveedor: "openrouter", modelo: CATALOGO[0]!.id, sufijo: "wxyz" });
    expect(r.body.acceso.verificadoEn).toBeTruthy();
    expect(JSON.stringify(r.body)).not.toContain(CLAVE);
    expect(JSON.stringify((await como(tokenCamila, "get")).body)).not.toContain(CLAVE);

    const fila = db().prepare("SELECT ia_clave_cifrada FROM usuario WHERE correo = ?").get(camila.correo) as { ia_clave_cifrada: string };
    expect(fila.ia_clave_cifrada).toMatch(/^v1\./);
    expect(fila.ia_clave_cifrada).not.toContain(CLAVE);
    expect(fila.ia_clave_cifrada).not.toContain(CLAVE.slice(8, 30));
  });

  it("rechaza un modelo que no está en el catálogo", async () => {
    const r = await como(tokenCamila, "put").send({ proveedor: "openrouter", clave: CLAVE, modelo: "inventado/modelo" });
    expect(r.status).toBe(400);
    expect(r.body.campos.modelo).toBeDefined();
    expect((await como(tokenCamila, "get")).body.acceso.estado).toBe("sin-configurar");
  });

  it("rechaza una clave de otro proveedor sin enviarla a ningún sitio", async () => {
    const espiaGemini = vi.spyOn(adaptadores.gemini, "listarModelos");
    const r = await como(tokenCamila, "post", "/modelos").send({ proveedor: "gemini", clave: "sk-ant-api03-unaClaveDeAnthropicDePrueba" });
    expect(r.status).toBe(400);
    expect(r.body.campos.clave).toMatch(/Anthropic/);
    expect(espiaGemini).not.toHaveBeenCalled();
  });

  it("no usa la clave guardada con otro proveedor", async () => {
    await configurar();
    const espiaOpenAI = vi.spyOn(adaptadores.openai, "listarModelos");
    const r = await como(tokenCamila, "post", "/modelos").send({ proveedor: "openai" });
    expect(r.status).toBe(422);
    expect(espiaOpenAI).not.toHaveBeenCalled();
  });

  it("cambia el modelo sin volver a pedir la clave", async () => {
    await configurar();
    listar.mockClear();
    const r = await como(tokenCamila, "put").send({ proveedor: "openrouter", modelo: CATALOGO[1]!.id });
    expect(r.status).toBe(200);
    expect(r.body.acceso.modelo).toBe(CATALOGO[1]!.id);
    expect(listar).toHaveBeenCalledWith(CLAVE);
  });

  it("prueba la conexión con la clave y el modelo guardados", async () => {
    await configurar();
    const r = await como(tokenCamila, "post", "/probar");
    expect(r.status).toBe(200);
    expect(r.body.latenciaMs).toBeGreaterThanOrEqual(0);
    expect(generar).toHaveBeenCalledWith(CLAVE, CATALOGO[0]!.id, expect.objectContaining({ maxTokens: 1024 }));
  });

  it("informa los errores del proveedor con su código, nunca con 401", async () => {
    await configurar();
    generar.mockRejectedValueOnce(new ErrorIA("clave-invalida"));
    const r = await como(tokenCamila, "post", "/probar");
    expect(r.status).toBe(422);
    expect(r.body.codigo).toBe("clave-invalida");
  });

  it("cada cuenta solo ve y usa su propio acceso", async () => {
    await configurar();
    expect((await como(tokenTomas, "get")).body.acceso.estado).toBe("sin-configurar");
    const r = await como(tokenTomas, "post", "/probar");
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe("sin-acceso");
    expect(generar).not.toHaveBeenCalled();
  });

  it("el docente no ve las claves al listar las cuentas", async () => {
    await configurar();
    const docente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
    const r = await request(app).get("/api/cuentas").set("Authorization", `Bearer ${docente}`);
    expect(r.status).toBe(200);
    const texto = JSON.stringify(r.body);
    expect(texto).not.toContain(CLAVE);
    expect(texto).not.toContain("v1.");
    expect(texto).not.toContain("wxyz");
  });

  it("si la clave guardada ya no se puede leer, lo informa", async () => {
    await configurar();
    db().prepare("UPDATE usuario SET ia_clave_cifrada = 'v1.aaaa.bbbb.cccc' WHERE correo = ?").run(camila.correo);
    expect((await como(tokenCamila, "get")).body.acceso.estado).toBe("ilegible");
    const r = await como(tokenCamila, "post", "/probar");
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe("acceso-ilegible");
  });

  it("elimina el acceso por completo", async () => {
    await configurar();
    expect((await como(tokenCamila, "delete")).status).toBe(204);
    expect((await como(tokenCamila, "get")).body.acceso.estado).toBe("sin-configurar");
    const fila = db()
      .prepare("SELECT ia_proveedor, ia_modelo, ia_clave_cifrada, ia_clave_sufijo FROM usuario WHERE correo = ?")
      .get(camila.correo);
    expect(fila).toEqual({ ia_proveedor: null, ia_modelo: null, ia_clave_cifrada: null, ia_clave_sufijo: null });
  });

  it("sin clave maestra en el servidor, no envía la clave a ningún proveedor", async () => {
    const maestra = config.iaClaveMaestra;
    (config as { iaClaveMaestra: Buffer | null }).iaClaveMaestra = null;
    try {
      for (const pedir of [() => configurar(), () => como(tokenCamila, "post", "/modelos").send({ proveedor: "openrouter", clave: CLAVE })]) {
        const r = await pedir();
        expect(r.status).toBe(503);
        expect(r.body.codigo).toBe("servidor-sin-ia");
      }
      expect(listar).not.toHaveBeenCalled();
    } finally {
      (config as { iaClaveMaestra: Buffer | null }).iaClaveMaestra = maestra;
    }
  });

  it("valida el formato de la clave", async () => {
    const r = await como(tokenCamila, "post", "/modelos").send({ proveedor: "openrouter", clave: "sk-or- con espacios y corta" });
    expect(r.status).toBe(400);
    expect(r.body.campos.clave).toBeDefined();
    expect(listar).not.toHaveBeenCalled();
  });

  it("nunca registra la clave en la consola", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const registro = vi.spyOn(console, "log").mockImplementation(() => {});
    await configurar();
    generar.mockRejectedValueOnce(new Error(`Incorrect API key provided: ${CLAVE}`));
    const r = await como(tokenCamila, "post", "/probar");
    expect(r.status).toBe(502);
    expect(r.body.codigo).toBe("proveedor-no-disponible");
    expect(JSON.stringify(r.body)).not.toContain(CLAVE);
    for (const espia of [error, aviso, registro]) {
      for (const llamada of espia.mock.calls) expect(JSON.stringify(llamada.map(String))).not.toContain(CLAVE);
    }
  });
});

describe("HU-18 límite de solicitudes al proveedor", () => {
  it("cuenta por usuario y responde con su propio código", async () => {
    const limitada = express();
    limitada.use(express.json());
    limitada.use("/api/acceso-ia", crearRutasAccesoIA({ limite: 2 }));
    limitada.use(manejadorErrores);
    const pedir = (token: string) =>
      request(limitada).post("/api/acceso-ia/modelos").set("Authorization", `Bearer ${token}`).send({ proveedor: "openrouter", clave: CLAVE });
    expect((await pedir(tokenCamila)).status).toBe(200);
    expect((await pedir(tokenCamila)).status).toBe(200);
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(429);
    expect(r.body.codigo).toBe("limite-local");
    // Otra cuenta tiene su propio contador, y consultar el estado no cuenta.
    expect((await pedir(tokenTomas)).status).toBe(200);
    expect((await request(limitada).get("/api/acceso-ia").set("Authorization", `Bearer ${tokenCamila}`)).status).toBe(200);
  });
});
