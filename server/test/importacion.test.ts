import { TAMANO_MAX_IMAGEN } from "@der/shared";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import type { RespuestaIA, SolicitudIA } from "../src/ia/adaptadores/tipos.js";
import { ErrorIA } from "../src/ia/errores.js";
import { adaptadores } from "../src/ia/proveedores.js";
import { VERSION_PROMPT_IMPORTACION } from "../src/importacion/prompt.js";

const CLAVE = "sk-or-v1-claveDePruebaImportacion0123456";
const MODELO = "google/gemini-flash";
const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };

/** Un PNG mínimo: la firma del formato y relleno hasta superar el tamaño mínimo. */
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 7)]).toString("base64");

const atributo = (nombre: string, extra: Record<string, unknown> = {}) => ({ nombre, clave: "ninguna", multivaluado: false, derivado: false, subatributos: [], ...extra });

/** Lo que respondería el modelo ante la imagen de una biblioteca. */
const BIBLIOTECA = {
  es_der: true,
  entidades: [
    { nombre: "Socio", debil: false, atributos: [atributo("RUT", { clave: "clave" }), atributo("Teléfono", { multivaluado: true }), atributo("Dirección", { subatributos: ["Calle", "Número"] })] },
    { nombre: "Libro", debil: false, atributos: [atributo("ISBN", { clave: "clave" }), atributo("Edad", { derivado: true })] },
    { nombre: "Ejemplar", debil: true, atributos: [atributo("Número", { clave: "parcial" })] },
  ],
  relaciones: [
    { nombre: "Presta", identificadora: false, participantes: [{ entidad: "socio", cardinalidad: "M", total: false, rol: "" }, { entidad: "Ejemplar", cardinalidad: "N", total: true, rol: "" }], atributos: [atributo("Fecha")] },
    { nombre: "Tiene", identificadora: true, participantes: [{ entidad: "Libro", cardinalidad: "1", total: false, rol: "" }, { entidad: "Ejemplar", cardinalidad: "N", total: true, rol: "" }, { entidad: "Revista", cardinalidad: "1", total: false, rol: "" }], atributos: [] },
    { nombre: "Recomienda", identificadora: false, participantes: [{ entidad: "Socio", cardinalidad: "1", total: false, rol: "recomienda" }, { entidad: "Socio", cardinalidad: "N", total: false, rol: "es recomendado" }], atributos: [] },
  ],
};

let app: ReturnType<typeof crearApp>;
let tokenDocente: string;
let ejercicioId: number;
let generar: ReturnType<typeof vi.spyOn<typeof adaptadores.openrouter, "generar">>;

const respuesta = (cuerpo: unknown, extra: Partial<RespuestaIA> = {}): RespuestaIA => ({
  texto: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  modelo: "google/gemini-flash-001",
  tokensEntrada: 1500,
  tokensSalida: 600,
  cortada: false,
  ...extra,
});

const importar = (cuerpo: unknown = { tipo: "image/png", datos: PNG }, token = tokenDocente, id: number | string = ejercicioId) =>
  request(app).post(`/api/importacion/${id}`).set("Authorization", `Bearer ${token}`).send(cuerpo as object);

const referenciaGuardada = () => (db().prepare("SELECT referencia_json FROM ejercicio WHERE id = ?").get(ejercicioId) as { referencia_json: string | null }).referencia_json;
const importaciones = () => db().prepare("SELECT * FROM importacion ORDER BY id").all() as Record<string, unknown>[];

async function configurarAcceso(imagenes: boolean | null) {
  vi.spyOn(adaptadores.openrouter, "listarModelos").mockResolvedValue([{ id: MODELO, nombre: "Gemini Flash", gratuito: false, imagenes }]);
  await request(app).put("/api/acceso-ia").set("Authorization", `Bearer ${tokenDocente}`).send({ proveedor: "openrouter", clave: CLAVE, modelo: MODELO });
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenDocente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
  ejercicioId = Number(db().prepare("INSERT INTO ejercicio (titulo, minimundo, referencia_json) VALUES ('Biblioteca', '', ?)").run('{"version":1,"nodos":[],"aristas":[]}').lastInsertRowid);
  await configurarAcceso(true);
  generar = vi.spyOn(adaptadores.openrouter, "generar").mockResolvedValue(respuesta(BIBLIOTECA));
});
afterEach(() => {
  vi.restoreAllMocks();
  cerrarDb();
});

describe("HU-23 importar el diagrama de referencia desde una imagen", () => {
  it("convierte la imagen con el acceso del docente y devuelve un borrador sin guardarlo", async () => {
    const r = await importar();
    expect(r.status).toBe(200);
    expect(r.body.importacion).toMatchObject({ modelo: "google/gemini-flash-001", entidades: 3, relaciones: 3, atributos: 9 });
    // La imagen va al proveedor del docente, con su clave y su modelo.
    const [clave, modelo, solicitud] = generar.mock.calls[0]! as [string, string, SolicitudIA];
    expect(clave).toBe(CLAVE);
    expect(modelo).toBe(MODELO);
    expect(solicitud.imagen).toEqual({ tipo: "image/png", datos: PNG });
    expect(solicitud.esquema?.nombre).toBe("der_importado");
    // El ejercicio no cambia: el borrador se guarda solo cuando el docente lo confirma.
    expect(referenciaGuardada()).toBe('{"version":1,"nodos":[],"aristas":[]}');
  });

  it("transcribe la notación de Chen completa", async () => {
    const { diagrama } = (await importar()).body.importacion;
    const nodo = (nombre: string) => diagrama.nodos.find((n: { nombre: string }) => n.nombre === nombre);
    expect(nodo("Ejemplar")).toMatchObject({ tipo: "entidad", debil: true });
    expect(nodo("Tiene")).toMatchObject({ tipo: "relacion", identificadora: true });
    expect(nodo("RUT")).toMatchObject({ tipo: "atributo", clave: "clave" });
    expect(diagrama.nodos.filter((n: { nombre: string }) => n.nombre === "Número").map((n: { clave: string }) => n.clave).sort()).toEqual(["ninguna", "parcial"]);
    expect(nodo("Teléfono")).toMatchObject({ multivaluado: true });
    expect(nodo("Edad")).toMatchObject({ derivado: true });
    expect(nodo("Dirección")).toMatchObject({ compuesto: true });
    const participaciones = diagrama.aristas.filter((a: { tipo: string }) => a.tipo === "participacion");
    // "M" se lee como muchos; el nombre de la entidad se reconoce sin importar mayúsculas.
    expect(participaciones.find((p: { relacion: string; entidad: string }) => p.relacion === nodo("Presta").id && p.entidad === nodo("Socio").id)).toMatchObject({ cardinalidad: "N", participacion: "parcial" });
    expect(participaciones.find((p: { relacion: string; entidad: string }) => p.relacion === nodo("Presta").id && p.entidad === nodo("Ejemplar").id)).toMatchObject({ participacion: "total" });
    // La relación recursiva conserva sus dos roles.
    expect(participaciones.filter((p: { relacion: string }) => p.relacion === nodo("Recomienda").id).map((p: { rol: string }) => p.rol)).toEqual(["recomienda", "es recomendado"]);
  });

  it("omite lo que no se puede incorporar y evita los nombres repetidos", async () => {
    generar.mockResolvedValue(
      respuesta({
        es_der: true,
        entidades: [
          { nombre: "Curso", debil: false, atributos: [atributo("Código", { clave: "clave" }), atributo("código"), { nombre: 3 }] },
          { nombre: "curso", debil: false, atributos: [] },
          { nombre: "  ", debil: false, atributos: [] },
        ],
        relaciones: [{ nombre: "Curso", identificadora: false, participantes: [{ entidad: "Sala", cardinalidad: "1", total: false, rol: "" }], atributos: [] }],
      }),
    );
    const r = (await importar()).body.importacion;
    expect(r.diagrama.nodos.map((n: { nombre: string }) => n.nombre)).toEqual(["Curso", "curso 2", "Entidad", "Código", "código 2", "Curso 3"]);
    // Un atributo mal formado y una participación con una entidad que no existe.
    expect(r.omitidos).toBe(2);
  });

  it("deja constancia de la conversión sin guardar la imagen ni el diagrama", async () => {
    await importar();
    expect(importaciones()).toEqual([
      expect.objectContaining({
        ejercicio_id: ejercicioId,
        proveedor: "openrouter",
        modelo: MODELO,
        modelo_respuesta: "google/gemini-flash-001",
        version_prompt: VERSION_PROMPT_IMPORTACION,
        codigo: null,
        formato: "image/png",
        bytes: 208,
        elementos: 15,
        omitidos: 1,
        tokens_entrada: 1500,
      }),
    ]);
  });

  it("es exclusiva del docente", async () => {
    await request(app).post("/api/auth/registro").send(camila);
    const estudiante = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    expect((await importar(undefined, estudiante)).status).toBe(403);
    expect((await request(app).post(`/api/importacion/${ejercicioId}`).send({ tipo: "image/png", datos: PNG })).status).toBe(401);
    expect(generar).not.toHaveBeenCalled();
  });

  it("responde 404 si el ejercicio no existe", async () => {
    expect((await importar(undefined, tokenDocente, 999)).status).toBe(404);
    expect((await importar(undefined, tokenDocente, "abc")).status).toBe(404);
    expect(generar).not.toHaveBeenCalled();
  });

  it("sin acceso a IA configurado, lo informa sin consultar a nadie", async () => {
    await request(app).delete("/api/acceso-ia").set("Authorization", `Bearer ${tokenDocente}`);
    const r = await importar();
    expect(r.status).toBe(409);
    expect(r.body.codigo).toBe("sin-acceso");
    expect(generar).not.toHaveBeenCalled();
  });

  it("el acceso informa si el modelo elegido admite imágenes", async () => {
    const ver = async () => (await request(app).get("/api/acceso-ia").set("Authorization", `Bearer ${tokenDocente}`)).body.acceso.imagenes;
    expect(await ver()).toBe(true);
    await configurarAcceso(null);
    expect(await ver()).toBeNull();
  });
});

describe("HU-24 errores de la importación", () => {
  it.each([
    ["un formato no admitido", { tipo: "image/gif", datos: PNG }],
    ["un archivo que no es del formato indicado", { tipo: "image/jpeg", datos: PNG }],
    ["un archivo casi vacío", { tipo: "image/png", datos: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64") }],
    ["datos que no están en base64", { tipo: "image/png", datos: "no es base64!" }],
  ])("rechaza %s antes de enviarlo", async (_caso, cuerpo) => {
    const r = await importar(cuerpo);
    expect(r.status).toBe(400);
    expect(r.body.campos?.imagen ?? r.body.campos?.tipo ?? r.body.campos?.datos).toBeTruthy();
    expect(generar).not.toHaveBeenCalled();
  });

  it("rechaza una imagen más grande que el máximo", async () => {
    const grande = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(TAMANO_MAX_IMAGEN)]).toString("base64");
    expect((await importar({ tipo: "image/png", datos: grande })).status).toBe(400);
    // Un cuerpo muy por encima del límite ni siquiera se lee.
    expect((await importar({ tipo: "image/png", datos: grande + grande })).status).toBe(413);
    expect(generar).not.toHaveBeenCalled();
  });

  it("si la imagen no es un DER reconocible, lo dice y no genera un diagrama", async () => {
    generar.mockResolvedValue(respuesta({ es_der: false, entidades: [], relaciones: [] }));
    const r = await importar();
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({ codigo: "imagen-no-reconocible" });
    expect(r.body).not.toHaveProperty("importacion");
    expect(importaciones()[0]).toMatchObject({ codigo: "imagen-no-reconocible", elementos: null });
  });

  it("advierte que el modelo no admite imágenes sin intentar la conversión", async () => {
    await configurarAcceso(false);
    const r = await importar();
    expect(r.status).toBe(422);
    expect(r.body.codigo).toBe("modelo-sin-imagenes");
    expect(generar).not.toHaveBeenCalled();
  });

  it("si el catálogo no lo informa y el modelo rechaza la solicitud, lo atribuye a la imagen", async () => {
    await configurarAcceso(null);
    generar.mockRejectedValue(new ErrorIA("modelo-no-disponible"));
    expect((await importar()).body.codigo).toBe("modelo-sin-imagenes");
  });

  it.each(["clave-invalida", "cuota-agotada", "tiempo-agotado"] as const)("traduce %s del proveedor y deja constancia", async (codigo) => {
    generar.mockRejectedValue(new ErrorIA(codigo));
    const r = await importar();
    expect(r.body.codigo).toBe(codigo);
    expect(JSON.stringify(r.body)).not.toContain(CLAVE);
    expect(importaciones()[0]).toMatchObject({ codigo });
    expect(referenciaGuardada()).toBe('{"version":1,"nodos":[],"aristas":[]}');
  });

  it("una respuesta ilegible que venía cortada se informa como cortada", async () => {
    generar.mockResolvedValue(respuesta('{"es_der": true, "entidades": [{"nom', { cortada: true }));
    expect((await importar()).body.codigo).toBe("respuesta-cortada");
    generar.mockResolvedValue(respuesta("no es JSON"));
    expect((await importar()).body.codigo).toBe("respuesta-invalida");
  });
});
