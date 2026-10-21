import express from "express";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { grupoCon, idDe } from "./ayudantes.js";
import { manejadorErrores } from "../src/errores.js";
import type { RespuestaIA, SolicitudIA } from "../src/ia/adaptadores/tipos.js";
import { ErrorIA } from "../src/ia/errores.js";
import { adaptadores } from "../src/ia/proveedores.js";
import { VERSION_PROMPT } from "../src/retroalimentacion/prompt.js";
import { crearRutasRetroalimentacion } from "../src/retroalimentacion/rutas.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const tomas = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };
const CLAVE = "sk-or-v1-claveDePruebaRetroalimentacion0123";
const MODELO = "meta/llama:free";

const atributo = (id: string, nombre: string, clave = "ninguna") => ({
  id,
  tipo: "atributo",
  nombre,
  x: 0,
  y: 0,
  clave,
  multivaluado: false,
  derivado: false,
  compuesto: false,
});

const MINIMUNDO = "Una biblioteca presta libros a sus socios. De cada socio se registra su RUT y su nombre; de cada libro, su ISBN.";
/** La referencia usa "Ejemplar", que no aparece en el minimundo ni en la solución: el modelo no debe nombrarlo. */
const REFERENCIA = {
  version: 1,
  nodos: [
    { id: "ref-socio", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false },
    { id: "ref-presta", tipo: "relacion", nombre: "Presta", x: 0, y: 0, identificadora: false },
    { id: "ref-ejemplar", tipo: "entidad", nombre: "Ejemplar", x: 0, y: 0, debil: false },
    atributo("ref-rut", "rut", "clave"),
    atributo("ref-isbn", "isbn", "clave"),
  ],
  aristas: [
    { id: "ref-p1", tipo: "participacion", relacion: "ref-presta", entidad: "ref-socio", participacion: "parcial", cardinalidad: "N" },
    { id: "ref-p2", tipo: "participacion", relacion: "ref-presta", entidad: "ref-ejemplar", participacion: "parcial", cardinalidad: "N" },
    { id: "ref-a1", tipo: "pertenencia", duenio: "ref-socio", atributo: "ref-rut" },
    { id: "ref-a2", tipo: "pertenencia", duenio: "ref-ejemplar", atributo: "ref-isbn" },
  ],
};
const SOLUCION = {
  version: 1,
  nodos: [
    { id: "alumno", tipo: "entidad", nombre: "Alumno", x: 0, y: 0, debil: false },
    { id: "pide", tipo: "relacion", nombre: "Pide", x: 200, y: 0, identificadora: false },
    { id: "libro", tipo: "entidad", nombre: "Libro", x: 400, y: 0, debil: false },
    atributo("nombre", "nombre", "clave"),
    atributo("isbn", "isbn", "clave"),
  ],
  aristas: [
    { id: "p1", tipo: "participacion", relacion: "pide", entidad: "alumno", participacion: "parcial", cardinalidad: "1" },
    { id: "p2", tipo: "participacion", relacion: "pide", entidad: "libro", participacion: "parcial", cardinalidad: "N" },
    { id: "a1", tipo: "pertenencia", duenio: "alumno", atributo: "nombre" },
    { id: "a2", tipo: "pertenencia", duenio: "libro", atributo: "isbn" },
  ],
};

let app: ReturnType<typeof crearApp>;
let tokenCamila: string;
let tokenTomas: string;
let ejercicioId: number;
let solucionId: number;

async function entrar(cuenta: typeof camila): Promise<string> {
  await request(app).post("/api/auth/registro").send(cuenta);
  return (await request(app).post("/api/auth/login").send({ correo: cuenta.correo, contrasena: cuenta.contrasena })).body.token;
}

const con = (token: string, r: request.Test) => r.set("Authorization", `Bearer ${token}`);
const pedir = (token: string, id = solucionId) => con(token, request(app).post(`/api/retroalimentacion/${id}`));
const verHistorial = (token: string, id = solucionId) => con(token, request(app).get(`/api/retroalimentacion/${id}`));
const contar = (tabla: string) => (db().prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;

function respuestaModelo(cuerpo: unknown, extra: Partial<RespuestaIA> = {}): RespuestaIA {
  return { texto: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), modelo: "meta/llama-3.3:free", tokensEntrada: 900, tokensSalida: 150, cortada: false, ...extra };
}

let generar: ReturnType<typeof vi.spyOn<typeof adaptadores.openrouter, "generar">>;

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenCamila = await entrar(camila);
  tokenTomas = await entrar(tomas);
  ejercicioId = Number(
    db()
      .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES ('Biblioteca', ?, 'basico', ?, 'publicado')")
      .run(MINIMUNDO, JSON.stringify(REFERENCIA)).lastInsertRowid,
  );
  grupoCon([idDe(camila.correo), idDe(tomas.correo)], [ejercicioId]);
  solucionId = (await con(tokenCamila, request(app).post(`/api/resolucion/${ejercicioId}`))).body.diagrama.id;
  await con(tokenCamila, request(app).put(`/api/diagramas/${solucionId}`)).send({ contenido: SOLUCION });

  vi.spyOn(adaptadores.openrouter, "listarModelos").mockResolvedValue([{ id: MODELO, nombre: "Llama", gratuito: true, imagenes: false }]);
  await con(tokenCamila, request(app).put("/api/acceso-ia")).send({ proveedor: "openrouter", clave: CLAVE, modelo: MODELO });
  generar = vi.spyOn(adaptadores.openrouter, "generar").mockResolvedValue(
    respuestaModelo({
      resumen: "Vas bien encaminada. Revisa las claves.",
      observaciones: [
        { tipo: "acierto", aspecto: "entidad", pista: "Alumno representa bien a quienes piden libros.", elementos: ["E1"] },
        { tipo: "falta", aspecto: "clave", pista: "¿Qué dato identifica a cada alumno según el minimundo?", elementos: ["[E1]", "X9"] },
        { tipo: "revisar", aspecto: "cardinalidad", pista: "¿Un alumno puede pedir más de un libro?", elementos: ["P1"] },
      ],
    }),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  cerrarDb();
});

describe("HU-19 pedir retroalimentación", () => {
  it("usa la clave del estudiante, guarda el resultado y cita los elementos de su diagrama", async () => {
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(201);
    const retro = r.body.retroalimentacion;
    expect(retro).toMatchObject({ proveedor: "openrouter", modelo: "meta/llama-3.3:free", resumen: "Vas bien encaminada. Revisa las claves." });
    expect(retro.observaciones).toHaveLength(3);
    expect(retro.observaciones[0]).toEqual({
      tipo: "acierto",
      aspecto: "entidad",
      pista: "Alumno representa bien a quienes piden libros.",
      elementos: [{ id: "alumno", nombre: "Alumno", tipo: "entidad" }],
    });
    // Los ids con corchetes se aceptan y los inexistentes se descartan.
    expect(retro.observaciones[1].elementos).toEqual([{ id: "alumno", nombre: "Alumno", tipo: "entidad" }]);
    expect(retro.observaciones[2].elementos).toEqual([{ id: "p1", nombre: "Alumno – Pide", tipo: "participacion" }]);
    expect(retro.huella).toContain("«Alumno»");
    expect(db().prepare("SELECT cortada, descartadas, version_prompt FROM retroalimentacion").get()).toEqual({ cortada: 0, descartadas: 0, version_prompt: VERSION_PROMPT });

    const [clave, modelo] = generar.mock.calls[0]!;
    expect(clave).toBe(CLAVE);
    expect(modelo).toBe(MODELO);
    expect(contar("retroalimentacion")).toBe(1);
    const fila = db().prepare("SELECT version_prompt, tokens_entrada, huella_ejercicio, modelo FROM retroalimentacion").get();
    expect(fila).toMatchObject({ version_prompt: expect.any(String), tokens_entrada: 900, modelo: MODELO });
    expect((fila as { huella_ejercicio: string }).huella_ejercicio).toMatch(/^[0-9a-f]{64}$/);
  });

  it("arma el prompt con el minimundo, la referencia sin identificadores y la solución con ids cortos", async () => {
    await pedir(tokenCamila);
    const solicitud = generar.mock.calls[0]![2] as SolicitudIA;
    expect(solicitud.esquema?.schema).toMatchObject({ type: "object", required: ["resumen", "observaciones"] });
    const [, referencia] = solicitud.mensaje.match(/<referencia>\n([\s\S]*?)\n<\/referencia>/)!;
    const [, solucion] = solicitud.mensaje.match(/<solucion_estudiante>\n([\s\S]*?)\n<\/solucion_estudiante>/)!;
    expect(solicitud.mensaje).toContain(`<minimundo>\n${MINIMUNDO}\n</minimundo>`);
    expect(referencia).toContain("«Ejemplar»");
    expect(referencia).not.toMatch(/\[[ERAP]\d+\]/);
    expect(solicitud.mensaje).not.toContain("ref-");
    expect(solucion).toContain("[E1] «Alumno»");
    expect(solucion).toContain("[P1] «Alumno» [E1] con cardinalidad 1");
    expect(solicitud.mensaje).not.toContain("observaciones_notacion");
    expect(solicitud.sistema).toMatch(/No reveles la referencia/);
  });

  it("descarta lo que nombra elementos que solo están en la referencia", async () => {
    generar.mockResolvedValueOnce(
      respuestaModelo({
        resumen: "Tu modelo avanza. Te falta la entidad Ejemplar que tiene la solución.",
        observaciones: [
          { tipo: "falta", aspecto: "entidad", pista: "Agrega una entidad EJEMPLAR conectada a Pide.", elementos: ["R1"] },
          { tipo: "revisar", aspecto: "atributo", pista: "Revisa qué atributos del socio pide el minimundo.", elementos: ["E1"] },
        ],
      }),
    );
    const retro = (await pedir(tokenCamila)).body.retroalimentacion;
    expect(retro.resumen).toBe("Tu modelo avanza.");
    expect(retro.observaciones).toHaveLength(1);
    expect(JSON.stringify(retro).toLowerCase()).not.toContain("ejemplar");
    const contenido = db().prepare("SELECT contenido_json FROM retroalimentacion").get() as { contenido_json: string };
    expect(JSON.parse(contenido.contenido_json).descartadas).toBe(1);
  });

  it("tolera un JSON envuelto en un bloque de código y corrige tipos desconocidos", async () => {
    generar.mockResolvedValueOnce(
      respuestaModelo('Claro:\n```json\n{"resumen":"Bien.","observaciones":[{"tipo":"error","pista":"Mira la relación.","elementos":["R1"]}]}\n```'),
    );
    const retro = (await pedir(tokenCamila)).body.retroalimentacion;
    expect(retro.observaciones[0]).toMatchObject({ tipo: "revisar", aspecto: "general", elementos: [{ id: "pide" }] });
  });

  it("recorta lo que el modelo escriba de más", async () => {
    generar.mockResolvedValueOnce(
      respuestaModelo({
        resumen: "a".repeat(2000),
        observaciones: Array.from({ length: 30 }, (_, i) => ({ tipo: "revisar", aspecto: "general", pista: `Pista ${i} ${"b".repeat(900)}`, elementos: [] })),
      }),
    );
    const retro = (await pedir(tokenCamila)).body.retroalimentacion;
    expect(retro.resumen.length).toBeLessThanOrEqual(700);
    expect(retro.observaciones).toHaveLength(10);
    expect(retro.observaciones[0].pista.length).toBeLessThanOrEqual(450);
  });
});

describe("HU-19 a quién y sobre qué", () => {
  it("solo sobre soluciones propias de ejercicios publicados, no vacías ni desmedidas", async () => {
    const practica = (await con(tokenCamila, request(app).post("/api/diagramas")).send({ titulo: "Práctica" })).body.diagrama.id;
    expect((await pedir(tokenCamila, practica)).status).toBe(400);
    expect((await pedir(tokenTomas)).status).toBe(404);
    expect((await pedir(tokenCamila, 9999)).status).toBe(404);

    db().prepare("UPDATE diagrama SET contenido_json = ? WHERE id = ?").run(JSON.stringify({ version: 1, nodos: [], aristas: [] }), solucionId);
    expect((await pedir(tokenCamila)).status).toBe(422);
    const enorme = { version: 1, nodos: Array.from({ length: 121 }, (_, i) => ({ id: `e${i}`, tipo: "entidad", nombre: `E${i}`, x: 0, y: 0, debil: false })), aristas: [] };
    db().prepare("UPDATE diagrama SET contenido_json = ? WHERE id = ?").run(JSON.stringify(enorme), solucionId);
    expect((await pedir(tokenCamila)).status).toBe(422);

    db().prepare("UPDATE diagrama SET contenido_json = ? WHERE id = ?").run(JSON.stringify(SOLUCION), solucionId);
    db().prepare("UPDATE ejercicio SET estado = 'borrador'").run();
    expect((await pedir(tokenCamila)).status).toBe(404);
    expect(generar).not.toHaveBeenCalled();
  });

  it("exige corregir la notación antes, sin consultar al proveedor", async () => {
    const sinClave = { ...SOLUCION, nodos: SOLUCION.nodos.filter((n) => n.id !== "isbn"), aristas: SOLUCION.aristas.filter((a) => a.id !== "a2") };
    db().prepare("UPDATE diagrama SET contenido_json = ? WHERE id = ?").run(JSON.stringify(sinClave), solucionId);
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ codigo: "notacion-pendiente", error: expect.stringMatching(/una observación de notación/) });
    expect(generar).not.toHaveBeenCalled();
    expect(contar("retroalimentacion")).toBe(0);
    expect(contar("retroalimentacion_intento")).toBe(0);
  });

  it("sin acceso configurado lo indica con su código", async () => {
    await con(tokenCamila, request(app).delete("/api/acceso-ia"));
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe("sin-acceso");
  });

  it("el docente no puede pedirla", async () => {
    const docente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
    expect((await pedir(docente)).status).toBe(403);
  });
});

describe("HU-22 cuando la retroalimentación no está disponible", () => {
  it("informa el error del proveedor, no guarda nada y no toca la solución", async () => {
    generar.mockRejectedValueOnce(new ErrorIA("cuota-agotada"));
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(503);
    expect(r.body.codigo).toBe("cuota-agotada");
    expect(JSON.stringify(r.body)).not.toContain(CLAVE);
    expect(contar("retroalimentacion")).toBe(0);
    expect(db().prepare("SELECT codigo, proveedor FROM retroalimentacion_intento").get()).toEqual({ codigo: "cuota-agotada", proveedor: "openrouter" });
    const guardada = (await con(tokenCamila, request(app).get(`/api/diagramas/${solucionId}`))).body.diagrama.contenido;
    expect(guardada.nodos).toHaveLength(SOLUCION.nodos.length);
  });

  it("una respuesta ilegible se informa como tal", async () => {
    generar.mockResolvedValueOnce(respuestaModelo("No puedo ayudarte con eso, pero aquí va un poema."));
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(502);
    expect(r.body.codigo).toBe("respuesta-invalida");
  });

  it("una respuesta cortada por el límite de tokens se informa como corte y deja la versión del prompt", async () => {
    generar.mockResolvedValueOnce(respuestaModelo('{"resumen": "Vas bien, pero', { cortada: true }));
    const r = await pedir(tokenCamila);
    expect(r.status).toBe(502);
    expect(r.body.codigo).toBe("respuesta-cortada");
    const intento = db().prepare("SELECT codigo, version_prompt, duracion_ms FROM retroalimentacion_intento").get() as Record<string, unknown>;
    expect(intento).toMatchObject({ codigo: "respuesta-cortada", version_prompt: VERSION_PROMPT });
    expect(intento.duracion_ms).toEqual(expect.any(Number));
  });

  it("atiende una solicitud a la vez por estudiante", async () => {
    let terminar!: (r: RespuestaIA) => void;
    generar.mockImplementationOnce(() => new Promise<RespuestaIA>((resolver) => (terminar = resolver)));
    const primera = pedir(tokenCamila).then((r) => r);
    await vi.waitFor(() => expect(generar).toHaveBeenCalledTimes(1));
    const segunda = await pedir(tokenCamila);
    expect(segunda.status).toBe(409);
    expect(segunda.body.codigo).toBe("en-curso");
    terminar(respuestaModelo({ resumen: "Listo.", observaciones: [] }));
    expect((await primera).status).toBe(201);
    expect((await pedir(tokenCamila)).status).toBe(201);
  });

  it("si el navegador cancela, se cancela la llamada al proveedor y se libera el turno", async () => {
    let senalRecibida: AbortSignal | undefined;
    generar.mockImplementationOnce(
      (_c, _m, _s, opciones) =>
        new Promise<RespuestaIA>((_resolver, rechazar) => {
          senalRecibida = opciones?.senal;
          opciones?.senal?.addEventListener("abort", () => rechazar(new ErrorIA("cancelada")));
        }),
    );
    const servidor = app.listen(0);
    try {
      const { port } = servidor.address() as AddressInfo;
      const control = new AbortController();
      const peticion = fetch(`http://127.0.0.1:${port}/api/retroalimentacion/${solucionId}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenCamila}` },
        signal: control.signal,
      }).catch((e: unknown) => e);
      await vi.waitFor(() => expect(generar).toHaveBeenCalledTimes(1));
      control.abort();
      await peticion;
      await vi.waitFor(() => expect(senalRecibida?.aborted).toBe(true));
      await vi.waitFor(() => expect(contar("retroalimentacion_intento")).toBe(1));
      expect((await pedir(tokenCamila)).status).toBe(201);
    } finally {
      servidor.close();
    }
  });

  it("limita las solicitudes por estudiante", async () => {
    const limitada = express();
    limitada.use("/api/retroalimentacion", crearRutasRetroalimentacion({ limite: 1 }));
    limitada.use(manejadorErrores);
    const enviar = () => request(limitada).post(`/api/retroalimentacion/${solucionId}`).set("Authorization", `Bearer ${tokenCamila}`);
    expect((await enviar()).status).toBe(201);
    const r = await enviar();
    expect(r.status).toBe(429);
    expect(r.body.codigo).toBe("limite-local");
  });
});

describe("HU-21 historial", () => {
  it("guarda cada retroalimentación en orden y es privado", async () => {
    await pedir(tokenCamila);
    generar.mockResolvedValueOnce(respuestaModelo({ resumen: "Segunda revisión.", observaciones: [] }));
    await pedir(tokenCamila);
    const r = await verHistorial(tokenCamila);
    expect(r.status).toBe(200);
    expect(r.body.retroalimentaciones.map((x: { resumen: string }) => x.resumen)).toEqual(["Vas bien encaminada. Revisa las claves.", "Segunda revisión."]);
    expect(r.body.retroalimentaciones[0]).toMatchObject({ proveedor: "openrouter", modelo: "meta/llama-3.3:free" });
    expect((await verHistorial(tokenTomas)).status).toBe(404);
  });

  it("la última de cada ejercicio, para el inicio, dice si el diagrama cambió después", async () => {
    const ultimas = () => con(tokenCamila, request(app).get("/api/retroalimentacion/ultimas"));
    expect((await ultimas()).body.ultimas).toEqual([]);

    await pedir(tokenCamila);
    generar.mockResolvedValueOnce(respuestaModelo({ resumen: "Segunda revisión.", observaciones: [] }));
    await pedir(tokenCamila);
    let r = await ultimas();
    expect(r.status).toBe(200);
    expect(r.body.ultimas).toHaveLength(1);
    expect(r.body.ultimas[0]).toMatchObject({ ejercicioId, vigente: true, retroalimentacion: { resumen: "Segunda revisión." } });

    // Mover una figura no cambia el significado; renombrarla sí.
    const movido = { ...SOLUCION, nodos: SOLUCION.nodos.map((n) => (n.id === "libro" ? { ...n, x: 999 } : n)) };
    await con(tokenCamila, request(app).put(`/api/diagramas/${solucionId}`)).send({ contenido: movido });
    expect((await ultimas()).body.ultimas[0].vigente).toBe(true);
    const renombrado = { ...SOLUCION, nodos: SOLUCION.nodos.map((n) => (n.id === "libro" ? { ...n, nombre: "Ejemplar" } : n)) };
    await con(tokenCamila, request(app).put(`/api/diagramas/${solucionId}`)).send({ contenido: renombrado });
    r = await ultimas();
    expect(r.body.ultimas[0].vigente).toBe(false);

    // Son privadas: Tomás no ve las de Camila.
    expect((await con(tokenTomas, request(app).get("/api/retroalimentacion/ultimas"))).body.ultimas).toEqual([]);
  });

  it("una fila dañada no impide ver el resto del historial", async () => {
    await pedir(tokenCamila);
    db().prepare("UPDATE retroalimentacion SET contenido_json = '{dañado', instantanea_json = 'tampoco'").run();
    const r = await verHistorial(tokenCamila);
    expect(r.status).toBe(200);
    expect(r.body.retroalimentaciones[0]).toMatchObject({ observaciones: [], huella: "" });
  });
});
