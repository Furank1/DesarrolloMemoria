import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";

const estudiante = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };

let app: ReturnType<typeof crearApp>;

beforeEach(() => {
  asegurarDocente(db());
  app = crearApp();
});
afterEach(() => cerrarDb());

describe("HU-01 registro", () => {
  it("crea la cuenta siempre como estudiante y no devuelve la contraseña", async () => {
    const r = await request(app).post("/api/auth/registro").send(estudiante);
    expect(r.status).toBe(201);
    expect(r.body.usuario).toMatchObject({ nombre: "Camila Rojas", correo: "camila@prueba.cl", rol: "estudiante", estado: "activa" });
    expect(JSON.stringify(r.body)).not.toContain("contrasena");
  });

  it("ignora un rol enviado en el cuerpo", async () => {
    const r = await request(app).post("/api/auth/registro").send({ ...estudiante, rol: "docente" });
    expect(r.status).toBe(201);
    expect(r.body.usuario.rol).toBe("estudiante");
  });

  it("rechaza un correo repetido, sin importar mayúsculas", async () => {
    await request(app).post("/api/auth/registro").send(estudiante);
    const r = await request(app).post("/api/auth/registro").send({ ...estudiante, correo: "CAMILA@prueba.cl" });
    expect(r.status).toBe(409);
    expect(r.body.campos.correo).toBeDefined();
  });

  it("devuelve errores específicos por campo", async () => {
    const r = await request(app).post("/api/auth/registro").send({ nombre: "A", correo: "no-es-correo", contrasena: "corta" });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.campos).sort()).toEqual(["contrasena", "correo", "nombre"]);
  });

  it("exige mayúscula y número en la contraseña", async () => {
    const r = await request(app).post("/api/auth/registro").send({ ...estudiante, contrasena: "solominusculas" });
    expect(r.status).toBe(400);
    expect(r.body.campos.contrasena).toMatch(/mayúscula/);
  });
});

describe("HU-02 sesión", () => {
  it("entra con credenciales correctas y devuelve token y usuario", async () => {
    await request(app).post("/api/auth/registro").send(estudiante);
    const r = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: estudiante.contrasena });
    expect(r.status).toBe(200);
    expect(r.body.token).toEqual(expect.any(String));
    expect(r.body.usuario.rol).toBe("estudiante");
  });

  it("usa el mismo mensaje para correo inexistente y contraseña incorrecta", async () => {
    await request(app).post("/api/auth/registro").send(estudiante);
    const a = await request(app).post("/api/auth/login").send({ correo: "nadie@prueba.cl", contrasena: "Segura123" });
    const b = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: "Incorrecta1" });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.error).toBe(b.body.error);
  });

  it("la cuenta de docente se crea en la puesta en marcha y puede entrar", async () => {
    const r = await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" });
    expect(r.status).toBe(200);
    expect(r.body.usuario.rol).toBe("docente");
  });

  it("no crea una segunda cuenta de docente al arrancar de nuevo", () => {
    expect(asegurarDocente(db())).toBe("existente");
    const n = db().prepare("SELECT COUNT(*) AS n FROM usuario WHERE rol = 'docente'").get() as { n: number };
    expect(n.n).toBe(1);
  });

  it("protege las rutas: sin token responde 401, con token devuelve el usuario", async () => {
    await request(app).post("/api/auth/registro").send(estudiante);
    const sin = await request(app).get("/api/auth/yo");
    expect(sin.status).toBe(401);
    const login = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: estudiante.contrasena });
    const con = await request(app).get("/api/auth/yo").set("Authorization", `Bearer ${login.body.token}`);
    expect(con.status).toBe(200);
    expect(con.body.usuario.correo).toBe(estudiante.correo);
  });

  it("una cuenta desactivada no puede entrar ni usar un token previo", async () => {
    await request(app).post("/api/auth/registro").send(estudiante);
    const login = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: estudiante.contrasena });
    db().prepare("UPDATE usuario SET estado = 'desactivada' WHERE correo = ?").run(estudiante.correo);
    const conToken = await request(app).get("/api/auth/yo").set("Authorization", `Bearer ${login.body.token}`);
    expect(conToken.status).toBe(403);
    const otroLogin = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: estudiante.contrasena });
    expect(otroLogin.status).toBe(403);
  });
});
