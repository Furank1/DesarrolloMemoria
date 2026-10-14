import bcrypt from "bcrypt";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearApp } from "../src/app.js";
import { correo } from "../src/correo.js";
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

  it("compara la contraseña aunque el correo no exista, para que el tiempo no lo delate", async () => {
    const comparar = vi.spyOn(bcrypt, "compareSync");
    const r = await request(app).post("/api/auth/login").send({ correo: "nadie@prueba.cl", contrasena: "Segura123" });
    expect(r.status).toBe(401);
    expect(comparar).toHaveBeenCalledTimes(1);
    comparar.mockRestore();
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

describe("HU-03 recuperación de contraseña", () => {
  /** Pide el enlace y devuelve el token que se habría enviado por correo, si se envió. */
  async function pedirToken(correoUsuario: string): Promise<string | null> {
    const espia = vi.spyOn(correo, "enviar");
    const r = await request(app).post("/api/auth/recuperar").send({ correo: correoUsuario });
    expect(r.status).toBe(200);
    const llamada = espia.mock.calls.at(-1);
    espia.mockRestore();
    if (!llamada) return null;
    return new URL(llamada[0].texto.match(/https?:\/\/\S+/)![0]).searchParams.get("token");
  }

  const nueva = "OtraClave456";

  beforeEach(async () => {
    await request(app).post("/api/auth/registro").send(estudiante);
  });

  it("responde lo mismo exista o no la cuenta, y solo envía correo si existe", async () => {
    const espia = vi.spyOn(correo, "enviar");
    const a = await request(app).post("/api/auth/recuperar").send({ correo: "nadie@prueba.cl" });
    expect(espia).not.toHaveBeenCalled();
    const b = await request(app).post("/api/auth/recuperar").send({ correo: estudiante.correo });
    expect(espia).toHaveBeenCalledOnce();
    expect(espia.mock.calls[0][0].para).toBe(estudiante.correo);
    expect(a.body).toEqual(b.body);
    espia.mockRestore();
  });

  it("guarda solo el hash del token", async () => {
    const token = await pedirToken(estudiante.correo);
    const fila = db().prepare("SELECT token_hash FROM token_recuperacion").get() as { token_hash: string };
    expect(fila.token_hash).not.toBe(token);
  });

  it("el enlace define la contraseña nueva y la antigua deja de servir", async () => {
    const token = await pedirToken(estudiante.correo);
    const r = await request(app).post("/api/auth/restablecer").send({ token, contrasena: nueva });
    expect(r.status).toBe(204);
    const conNueva = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: nueva });
    expect(conNueva.status).toBe(200);
    const conAntigua = await request(app).post("/api/auth/login").send({ correo: estudiante.correo, contrasena: estudiante.contrasena });
    expect(conAntigua.status).toBe(401);
  });

  it("no acepta un enlace ya usado", async () => {
    const token = await pedirToken(estudiante.correo);
    await request(app).post("/api/auth/restablecer").send({ token, contrasena: nueva });
    const r = await request(app).post("/api/auth/restablecer").send({ token, contrasena: "Tercera789" });
    expect(r.status).toBe(400);
  });

  it("no acepta un enlace vencido", async () => {
    const token = await pedirToken(estudiante.correo);
    db().prepare("UPDATE token_recuperacion SET expira_en = datetime('now', '-1 minute')").run();
    const r = await request(app).post("/api/auth/restablecer").send({ token, contrasena: nueva });
    expect(r.status).toBe(400);
  });

  it("pedir un enlace nuevo invalida el anterior", async () => {
    const primero = await pedirToken(estudiante.correo);
    const segundo = await pedirToken(estudiante.correo);
    const r1 = await request(app).post("/api/auth/restablecer").send({ token: primero, contrasena: nueva });
    expect(r1.status).toBe(400);
    const r2 = await request(app).post("/api/auth/restablecer").send({ token: segundo, contrasena: nueva });
    expect(r2.status).toBe(204);
  });

  it("exige que la contraseña nueva cumpla los requisitos mínimos", async () => {
    const token = await pedirToken(estudiante.correo);
    const r = await request(app).post("/api/auth/restablecer").send({ token, contrasena: "corta" });
    expect(r.status).toBe(400);
    expect(r.body.campos.contrasena).toBeDefined();
  });

  it("una cuenta desactivada no recibe enlace", async () => {
    db().prepare("UPDATE usuario SET estado = 'desactivada' WHERE correo = ?").run(estudiante.correo);
    expect(await pedirToken(estudiante.correo)).toBeNull();
  });
});
