import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";

const estudiante = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const otro = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };

let app: ReturnType<typeof crearApp>;
let token: string;

function entrar(correo: string, contrasena: string) {
  return request(app).post("/api/auth/login").send({ correo, contrasena });
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  await request(app).post("/api/auth/registro").send(estudiante);
  await request(app).post("/api/auth/registro").send(otro);
  token = (await entrar(estudiante.correo, estudiante.contrasena)).body.token;
});
afterEach(() => cerrarDb());

function editarPerfil(cuerpo: object) {
  return request(app).patch("/api/perfil").set("Authorization", `Bearer ${token}`).send(cuerpo);
}

function cambiarContrasena(cuerpo: object) {
  return request(app).put("/api/perfil/contrasena").set("Authorization", `Bearer ${token}`).send(cuerpo);
}

describe("HU-04 datos del perfil", () => {
  it("exige sesión", async () => {
    const r = await request(app).patch("/api/perfil").send({ nombre: "X Y", correo: estudiante.correo });
    expect(r.status).toBe(401);
  });

  it("cambia el nombre sin pedir contraseña y el cambio se refleja", async () => {
    const r = await editarPerfil({ nombre: "Camila Rojas Soto", correo: estudiante.correo });
    expect(r.status).toBe(200);
    expect(r.body.usuario.nombre).toBe("Camila Rojas Soto");
    const yo = await request(app).get("/api/auth/yo").set("Authorization", `Bearer ${token}`);
    expect(yo.body.usuario.nombre).toBe("Camila Rojas Soto");
  });

  it("mantener el mismo correo, con otras mayúsculas, no cuenta como cambio ni como repetido", async () => {
    const r = await editarPerfil({ nombre: estudiante.nombre, correo: "Camila@Prueba.cl" });
    expect(r.status).toBe(200);
  });

  it("cambiar el correo exige la contraseña actual correcta", async () => {
    const sin = await editarPerfil({ nombre: estudiante.nombre, correo: "camila.nueva@prueba.cl" });
    expect(sin.status).toBe(400);
    expect(sin.body.campos.contrasenaActual).toBeDefined();
    const mal = await editarPerfil({ nombre: estudiante.nombre, correo: "camila.nueva@prueba.cl", contrasenaActual: "Incorrecta1" });
    expect(mal.status).toBe(400);
  });

  it("con la contraseña, cambia el correo y se entra con el nuevo", async () => {
    const r = await editarPerfil({ nombre: estudiante.nombre, correo: "camila.nueva@prueba.cl", contrasenaActual: estudiante.contrasena });
    expect(r.status).toBe(200);
    expect(r.body.usuario.correo).toBe("camila.nueva@prueba.cl");
    expect((await entrar("camila.nueva@prueba.cl", estudiante.contrasena)).status).toBe(200);
    expect((await entrar(estudiante.correo, estudiante.contrasena)).status).toBe(401);
  });

  it("no permite usar el correo de otra cuenta", async () => {
    const r = await editarPerfil({ nombre: estudiante.nombre, correo: "TOMAS@prueba.cl", contrasenaActual: estudiante.contrasena });
    expect(r.status).toBe(409);
    expect(r.body.campos.correo).toBeDefined();
  });

  it("ignora un rol enviado en el cuerpo", async () => {
    const r = await editarPerfil({ nombre: estudiante.nombre, correo: estudiante.correo, rol: "docente" });
    expect(r.status).toBe(200);
    expect(r.body.usuario.rol).toBe("estudiante");
  });

  it("valida el nombre y el formato del correo", async () => {
    const r = await editarPerfil({ nombre: "A", correo: "no-es-correo" });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.campos).sort()).toEqual(["correo", "nombre"]);
  });
});

describe("HU-04 cambio de contraseña", () => {
  it("rechaza una contraseña actual incorrecta", async () => {
    const r = await cambiarContrasena({ actual: "Incorrecta1", nueva: "OtraClave789" });
    expect(r.status).toBe(400);
    expect(r.body.campos.actual).toBeDefined();
  });

  it("exige los requisitos mínimos en la nueva", async () => {
    const r = await cambiarContrasena({ actual: estudiante.contrasena, nueva: "corta" });
    expect(r.status).toBe(400);
    expect(r.body.campos.nueva).toBeDefined();
  });

  it("reemplaza la contraseña: la nueva sirve y la antigua no", async () => {
    const r = await cambiarContrasena({ actual: estudiante.contrasena, nueva: "OtraClave789" });
    expect(r.status).toBe(204);
    expect((await entrar(estudiante.correo, "OtraClave789")).status).toBe(200);
    expect((await entrar(estudiante.correo, estudiante.contrasena)).status).toBe(401);
  });
});
