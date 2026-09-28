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

function entrar(correo: string, contrasena: string) {
  return request(app).post("/api/auth/login").send({ correo, contrasena });
}

function comoDocente(metodo: "get" | "patch" | "delete", ruta: string) {
  return request(app)[metodo](`/api/cuentas${ruta}`).set("Authorization", `Bearer ${tokenDocente}`);
}

function idDocente(): number {
  return (db().prepare("SELECT id FROM usuario WHERE rol = 'docente'").get() as { id: number }).id;
}

/** Crea un grupo y le agrega la cuenta, directo en la base: lo que se prueba aquí es HU-05, no HU-14. */
function agregarAGrupo(usuarioId: number, nombre = "Sección 1"): number {
  const grupo = Number(db().prepare("INSERT INTO grupo (nombre) VALUES (?)").run(nombre).lastInsertRowid);
  db().prepare("INSERT INTO pertenencia (grupo_id, usuario_id) VALUES (?, ?)").run(grupo, usuarioId);
  return grupo;
}

/** Un diagrama con dos retroalimentaciones. */
function agregarTrabajo(usuarioId: number): void {
  const diagrama = Number(db().prepare("INSERT INTO diagrama (usuario_id, titulo) VALUES (?, 'Biblioteca')").run(usuarioId).lastInsertRowid);
  const insertar = db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo) VALUES (?, '{}', 'ok', 'p', 'm')");
  insertar.run(diagrama);
  insertar.run(diagrama);
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  idCamila = (await request(app).post("/api/auth/registro").send(camila)).body.usuario.id;
  await request(app).post("/api/auth/registro").send(tomas);
  tokenDocente = (await entrar("docente@prueba.cl", "Docente123")).body.token;
});
afterEach(() => cerrarDb());

describe("HU-05 acceso", () => {
  it("exige sesión y rol de docente", async () => {
    expect((await request(app).get("/api/cuentas")).status).toBe(401);
    const tokenEstudiante = (await entrar(camila.correo, camila.contrasena)).body.token;
    const r = await request(app).get("/api/cuentas").set("Authorization", `Bearer ${tokenEstudiante}`);
    expect(r.status).toBe(403);
  });

  it("no permite operar sobre la cuenta de docente", async () => {
    const id = idDocente();
    expect((await comoDocente("patch", `/${id}/estado`).send({ estado: "desactivada" })).status).toBe(404);
    expect((await comoDocente("get", `/${id}/impacto`)).status).toBe(404);
    expect((await comoDocente("delete", `/${id}`)).status).toBe(404);
    expect((await entrar("docente@prueba.cl", "Docente123")).status).toBe(200);
  });
});

describe("HU-05 listado", () => {
  it("lista solo estudiantes, con fecha de registro y sus grupos", async () => {
    agregarAGrupo(idCamila, "Sección 1");
    const r = await comoDocente("get", "");
    expect(r.status).toBe(200);
    expect(r.body.cuentas.map((c: { correo: string }) => c.correo)).toEqual([camila.correo, tomas.correo]);
    const c = r.body.cuentas[0];
    expect(c).toMatchObject({ nombre: camila.nombre, estado: "activa", desactivadoEn: null, grupos: [{ nombre: "Sección 1" }] });
    expect(c.creadoEn).toEqual(expect.any(String));
  });
});

describe("HU-05 desactivar y reactivar", () => {
  it("desactivar registra la fecha, retira de los grupos e impide entrar, conservando los datos", async () => {
    agregarAGrupo(idCamila);
    agregarTrabajo(idCamila);
    const r = await comoDocente("patch", `/${idCamila}/estado`).send({ estado: "desactivada" });
    expect(r.status).toBe(200);
    expect(r.body.cuenta.estado).toBe("desactivada");
    expect(r.body.cuenta.desactivadoEn).toEqual(expect.any(String));
    expect(r.body.cuenta.grupos).toEqual([]);
    expect((await entrar(camila.correo, camila.contrasena)).status).toBe(403);
    const diagramas = db().prepare("SELECT COUNT(*) AS n FROM diagrama WHERE usuario_id = ?").get(idCamila) as { n: number };
    expect(diagramas.n).toBe(1);
  });

  it("reactivar devuelve el acceso y limpia la fecha", async () => {
    await comoDocente("patch", `/${idCamila}/estado`).send({ estado: "desactivada" });
    const r = await comoDocente("patch", `/${idCamila}/estado`).send({ estado: "activa" });
    expect(r.body.cuenta).toMatchObject({ estado: "activa", desactivadoEn: null });
    expect((await entrar(camila.correo, camila.contrasena)).status).toBe(200);
  });

  it("rechaza un estado desconocido", async () => {
    const r = await comoDocente("patch", `/${idCamila}/estado`).send({ estado: "borrada" });
    expect(r.status).toBe(400);
  });
});

describe("HU-05 eliminar", () => {
  it("informa lo que se perdería", async () => {
    agregarAGrupo(idCamila);
    agregarTrabajo(idCamila);
    const r = await comoDocente("get", `/${idCamila}/impacto`);
    expect(r.body).toEqual({ diagramas: 1, retroalimentaciones: 2, grupos: 1 });
  });

  it("borra la cuenta con sus diagramas, retroalimentaciones y grupos, y deja constancia", async () => {
    agregarAGrupo(idCamila);
    agregarTrabajo(idCamila);
    const r = await comoDocente("delete", `/${idCamila}`);
    expect(r.status).toBe(204);

    const contar = (sql: string) => (db().prepare(sql).get() as { n: number }).n;
    expect(contar(`SELECT COUNT(*) AS n FROM usuario WHERE id = ${idCamila}`)).toBe(0);
    expect(contar("SELECT COUNT(*) AS n FROM diagrama")).toBe(0);
    expect(contar("SELECT COUNT(*) AS n FROM retroalimentacion")).toBe(0);
    expect(contar("SELECT COUNT(*) AS n FROM pertenencia")).toBe(0);

    const eliminadas = await comoDocente("get", "/eliminadas");
    expect(eliminadas.body.eliminadas).toHaveLength(1);
    expect(eliminadas.body.eliminadas[0]).toMatchObject({ nombre: camila.nombre, correo: camila.correo });
    expect(eliminadas.body.eliminadas[0].eliminadoEn).toEqual(expect.any(String));

    const listado = await comoDocente("get", "");
    expect(listado.body.cuentas.map((c: { correo: string }) => c.correo)).toEqual([tomas.correo]);
  });

  it("el correo queda libre para registrarse de nuevo", async () => {
    await comoDocente("delete", `/${idCamila}`);
    const r = await request(app).post("/api/auth/registro").send(camila);
    expect(r.status).toBe(201);
  });

  it("responde 404 si la cuenta ya no existe", async () => {
    await comoDocente("delete", `/${idCamila}`);
    expect((await comoDocente("delete", `/${idCamila}`)).status).toBe(404);
  });
});
