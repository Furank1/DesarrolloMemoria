import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const tomas = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };

let app: ReturnType<typeof crearApp>;
let tokenDocente: string;
let idCamila: number;
let idTomas: number;

function como(metodo: "get" | "post" | "put" | "delete", ruta = "") {
  return request(app)[metodo](`/api/grupos${ruta}`).set("Authorization", `Bearer ${tokenDocente}`);
}

async function crear(nombre = "Sección 1", descripcion?: string): Promise<number> {
  return (await como("post").send({ nombre, descripcion })).body.grupo.id;
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  idCamila = (await request(app).post("/api/auth/registro").send(camila)).body.usuario.id;
  idTomas = (await request(app).post("/api/auth/registro").send(tomas)).body.usuario.id;
  tokenDocente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
});
afterEach(() => cerrarDb());

describe("HU-14 grupos", () => {
  it("es exclusivo del docente", async () => {
    const estudiante = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    expect((await request(app).get("/api/grupos").set("Authorization", `Bearer ${estudiante}`)).status).toBe(403);
  });

  it("crea, lista con sus cantidades, edita y elimina", async () => {
    const r = await como("post").send({ nombre: "  Sección 1 ", descripcion: "Primer semestre 2026" });
    expect(r.status).toBe(201);
    expect(r.body.grupo).toMatchObject({ nombre: "Sección 1", descripcion: "Primer semestre 2026", integrantes: 0, ejercicios: 0 });
    const id = r.body.grupo.id;
    expect((await como("post").send({ nombre: "" })).status).toBe(400);

    await como("post", `/${id}/integrantes`).send({ usuarioId: idCamila });
    expect((await como("get")).body.grupos[0]).toMatchObject({ id, integrantes: 1 });

    const editado = await como("put", `/${id}`).send({ nombre: "Sección A" });
    expect(editado.body.grupo).toMatchObject({ nombre: "Sección A", descripcion: "" });

    expect((await como("delete", `/${id}`)).status).toBe(204);
    expect((await como("get", `/${id}`)).status).toBe(404);
    expect((db().prepare("SELECT COUNT(*) AS n FROM pertenencia").get() as { n: number }).n).toBe(0);
  });

  it("agrega y quita integrantes; un estudiante puede estar en varios grupos", async () => {
    const a = await crear("Sección 1");
    const b = await crear("Sección 2");
    await como("post", `/${a}/integrantes`).send({ usuarioId: idTomas });
    const r = await como("post", `/${a}/integrantes`).send({ usuarioId: idCamila });
    expect(r.status).toBe(201);
    expect(r.body.grupo.integrantes.map((i: { nombre: string }) => i.nombre)).toEqual(["Camila Rojas", "Tomás Muñoz"]);
    expect((await como("post", `/${b}/integrantes`).send({ usuarioId: idCamila })).status).toBe(201);

    const quitado = await como("delete", `/${a}/integrantes/${idCamila}`);
    expect(quitado.body.grupo.integrantes).toHaveLength(1);
    expect((await como("delete", `/${a}/integrantes/${idCamila}`)).status).toBe(404);
    expect((await como("get", `/${b}`)).body.grupo.integrantes).toHaveLength(1);
  });

  it("no agrega dos veces al mismo estudiante, ni al docente, ni cuentas desactivadas", async () => {
    const id = await crear();
    await como("post", `/${id}/integrantes`).send({ usuarioId: idCamila });
    const repetido = await como("post", `/${id}/integrantes`).send({ usuarioId: idCamila });
    expect(repetido.status).toBe(409);
    expect(repetido.body.error).toContain("Camila Rojas");

    const idDocente = (db().prepare("SELECT id FROM usuario WHERE rol = 'docente'").get() as { id: number }).id;
    expect((await como("post", `/${id}/integrantes`).send({ usuarioId: idDocente })).status).toBe(404);
    expect((await como("post", `/${id}/integrantes`).send({ usuarioId: 9999 })).status).toBe(404);

    db().prepare("UPDATE usuario SET estado = 'desactivada' WHERE id = ?").run(idTomas);
    expect((await como("post", `/${id}/integrantes`).send({ usuarioId: idTomas })).status).toBe(400);
  });

  it("quitar a un estudiante o eliminar el grupo conserva sus soluciones y retroalimentaciones", async () => {
    const id = await crear();
    await como("post", `/${id}/integrantes`).send({ usuarioId: idCamila });
    const ejercicio = Number(db().prepare("INSERT INTO ejercicio (titulo) VALUES ('Biblioteca')").run().lastInsertRowid);
    const solucion = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(idCamila, ejercicio).lastInsertRowid);
    db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo) VALUES (?, '{}', 'ok', 'p', 'm')").run(solucion);

    await como("delete", `/${id}/integrantes/${idCamila}`);
    await como("delete", `/${id}`);
    const contar = (tabla: string) => (db().prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;
    expect([contar("diagrama"), contar("retroalimentacion")]).toEqual([1, 1]);
  });
});
