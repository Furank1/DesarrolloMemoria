import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const referencia = {
  version: 1,
  nodos: [
    { id: "ent-1", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false },
    { id: "atr-1", tipo: "atributo", nombre: "rut", x: 0, y: -80, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
  ],
  aristas: [{ id: "con-1", tipo: "pertenencia", duenio: "ent-1", atributo: "atr-1" }],
};
const completo = { minimundo: "La biblioteca registra a sus socios.", dificultad: "basico", referencia };

let app: ReturnType<typeof crearApp>;
let tokenDocente: string;

function como(metodo: "get" | "post" | "put" | "patch" | "delete", ruta = "", token = tokenDocente) {
  return request(app)[metodo](`/api/ejercicios${ruta}`).set("Authorization", `Bearer ${token}`);
}

async function crear(titulo = "Biblioteca"): Promise<number> {
  return (await como("post").send({ titulo })).body.ejercicio.id;
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenDocente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
});
afterEach(() => cerrarDb());

describe("HU-11 crear y editar ejercicios", () => {
  it("es exclusivo del docente", async () => {
    await request(app).post("/api/auth/registro").send(camila);
    const estudiante = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    expect((await como("get", "", estudiante)).status).toBe(403);
    expect((await request(app).get("/api/ejercicios")).status).toBe(401);
  });

  it("un ejercicio nace como borrador vacío y guarda minimundo, dificultad y referencia", async () => {
    const id = await crear();
    const nuevo = (await como("get", `/${id}`)).body.ejercicio;
    expect(nuevo).toMatchObject({ titulo: "Biblioteca", minimundo: "", dificultad: null, estado: "borrador", referencia: { nodos: [], aristas: [] } });

    const r = await como("put", `/${id}`).send({ titulo: "Biblioteca universitaria", ...completo });
    expect(r.status).toBe(200);
    const guardado = (await como("get", `/${id}`)).body.ejercicio;
    expect(guardado).toMatchObject({ titulo: "Biblioteca universitaria", minimundo: completo.minimundo, dificultad: "basico", estado: "borrador" });
    expect(guardado.referencia).toEqual(referencia);
  });

  it("rechaza una referencia incoherente o una dificultad desconocida", async () => {
    const id = await crear();
    const rota = { ...referencia, aristas: [{ id: "con-1", tipo: "pertenencia", duenio: "nadie", atributo: "atr-1" }] };
    expect((await como("put", `/${id}`).send({ referencia: rota })).status).toBe(400);
    expect((await como("put", `/${id}`).send({ dificultad: "experto" })).status).toBe(400);
  });
});

describe("HU-12 gestionar y publicar", () => {
  it("no publica sin minimundo, dificultad o referencia, e indica qué falta", async () => {
    const id = await crear();
    const r = await como("patch", `/${id}/estado`).send({ estado: "publicado" });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.campos).sort()).toEqual(["dificultad", "minimundo", "referencia"]);

    await como("put", `/${id}`).send({ minimundo: "Algo", referencia });
    const r2 = await como("patch", `/${id}/estado`).send({ estado: "publicado" });
    expect(Object.keys(r2.body.campos)).toEqual(["dificultad"]);
  });

  it("publica, despublica y lista con su estado", async () => {
    const id = await crear();
    await como("put", `/${id}`).send(completo);
    expect((await como("patch", `/${id}/estado`).send({ estado: "publicado" })).body.ejercicio.estado).toBe("publicado");
    expect((await como("get")).body.ejercicios[0]).toMatchObject({ id, estado: "publicado", dificultad: "basico", grupos: 0, soluciones: 0 });
    expect((await como("patch", `/${id}/estado`).send({ estado: "borrador" })).body.ejercicio.estado).toBe("borrador");
  });

  it("un ejercicio publicado se puede editar, pero no dejar incompleto", async () => {
    const id = await crear();
    await como("put", `/${id}`).send(completo);
    await como("patch", `/${id}/estado`).send({ estado: "publicado" });
    expect((await como("put", `/${id}`).send({ minimundo: "Otro minimundo" })).status).toBe(200);
    const r = await como("put", `/${id}`).send({ minimundo: "   " });
    expect(r.status).toBe(400);
    expect(r.body.campos.minimundo).toBeDefined();
    expect((await como("get", `/${id}`)).body.ejercicio.minimundo).toBe("Otro minimundo");
  });

  it("advierte grupos y soluciones asociados y los elimina en cascada", async () => {
    const id = await crear();
    await request(app).post("/api/auth/registro").send(camila);
    const usuario = (db().prepare("SELECT id FROM usuario WHERE correo = ?").get(camila.correo) as { id: number }).id;
    const grupo = Number(db().prepare("INSERT INTO grupo (nombre) VALUES ('Sección 1')").run().lastInsertRowid);
    db().prepare("INSERT INTO grupo_ejercicio (grupo_id, ejercicio_id, nivel) VALUES (?, ?, 'basico')").run(grupo, id);
    const solucion = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(usuario, id).lastInsertRowid);
    db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo) VALUES (?, '{}', 'ok', 'p', 'm')").run(solucion);

    expect((await como("get", `/${id}/impacto`)).body).toEqual({ grupos: 1, soluciones: 1, retroalimentaciones: 1 });
    expect((await como("get")).body.ejercicios[0]).toMatchObject({ grupos: 1, soluciones: 1 });
    expect((await como("delete", `/${id}`)).status).toBe(204);
    expect((await como("get", `/${id}`)).status).toBe(404);
    const quedan = (tabla: string) => (db().prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;
    expect([quedan("grupo_ejercicio"), quedan("diagrama"), quedan("retroalimentacion"), quedan("grupo")]).toEqual([0, 0, 0, 1]);
  });
});
