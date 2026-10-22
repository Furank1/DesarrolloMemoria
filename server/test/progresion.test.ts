import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { calcularNiveles } from "../src/progresion/calculo.js";
import { grupoCon, idDe } from "./ayudantes.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const tomas = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };

let app: ReturnType<typeof crearApp>;
let tokenCamila: string;
let tokenTomas: string;
let tokenDocente: string;

async function entrar(cuenta: { correo: string; contrasena: string }, registrar = true): Promise<string> {
  if (registrar) await request(app).post("/api/auth/registro").send(cuenta);
  return (await request(app).post("/api/auth/login").send({ correo: cuenta.correo, contrasena: cuenta.contrasena })).body.token;
}

const con = (token: string, r: request.Test) => r.set("Authorization", `Bearer ${token}`);
const misGrupos = async (token: string) => (await con(token, request(app).get("/api/progresion"))).body.grupos;
const verGrupo = (token: string, id: number) => con(token, request(app).get(`/api/progresion/${id}`));
const abrir = (token: string, id: number) => con(token, request(app).post(`/api/resolucion/${id}`));
const marcar = (token: string, id: number, terminado = true) => con(token, request(app).put(`/api/resolucion/${id}/terminado`)).send({ terminado });

/** Abre el ejercicio y lo marca como terminado. */
async function completar(token: string, id: number) {
  await abrir(token, id);
  return marcar(token, id);
}

function ejercicio(titulo: string, dificultad: string): number {
  return Number(
    db()
      .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES (?, ?, ?, '{}', 'publicado')")
      .run(titulo, `Minimundo secreto de ${titulo}.`, dificultad).lastInsertRowid,
  );
}

type Nivel = { nivel: string; desbloqueado: boolean; faltan: number; ejercicios: { titulo: string; estado: string }[] };
const resumen = (niveles: Nivel[]) => niveles.map((n) => [n.nivel, n.desbloqueado, n.faltan]);

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenCamila = await entrar(camila);
  tokenTomas = await entrar(tomas);
  tokenDocente = await entrar({ correo: "docente@prueba.cl", contrasena: "Docente123" }, false);
});
afterEach(() => cerrarDb());

describe("HU-16 regla de desbloqueo", () => {
  const e = (id: number, nivel: "basico" | "intermedio" | "avanzado", completado = false) => ({ id, nivel, completado });

  it("el primer nivel con ejercicios está siempre desbloqueado y los vacíos no aparecen", () => {
    const { niveles, nuevos } = calcularNiveles([e(1, "intermedio"), e(2, "avanzado")], new Set());
    expect(niveles.map((n) => [n.nivel, n.desbloqueado])).toEqual([
      ["intermedio", true],
      ["avanzado", false],
    ]);
    expect(nuevos).toEqual(["intermedio"]);
  });

  it("un nivel se desbloquea al completar el anterior, aunque uno más bajo tenga pendientes", () => {
    const ruta = [e(1, "basico"), e(2, "intermedio", true), e(3, "avanzado")];
    // Intermedio quedó desbloqueado antes y básico tiene un ejercicio nuevo sin hacer.
    const { niveles, nuevos } = calcularNiveles(ruta, new Set(["basico", "intermedio"] as const));
    expect(niveles.map((n) => [n.nivel, n.desbloqueado, n.faltan])).toEqual([
      ["basico", true, 1],
      ["intermedio", true, 0],
      ["avanzado", true, 1],
    ]);
    expect(nuevos).toEqual(["avanzado"]);
  });
});

describe("HU-16 mis grupos", () => {
  it("es exclusivo del estudiante y solo muestra sus grupos", async () => {
    expect((await con(tokenDocente, request(app).get("/api/progresion"))).status).toBe(403);
    const ajeno = grupoCon([idDe(tomas.correo)], [], "Sección 2");
    grupoCon([idDe(camila.correo)], [], "Sección 1");
    expect((await misGrupos(tokenCamila)).map((g: { grupo: { nombre: string } }) => g.grupo.nombre)).toEqual(["Sección 1"]);
    expect((await verGrupo(tokenCamila, ajeno)).status).toBe(404);
  });

  it("muestra los niveles en orden, con el primero desbloqueado y los bloqueados sin minimundo", async () => {
    const [a, b, c] = [ejercicio("Biblioteca", "basico"), ejercicio("Hotel", "basico"), ejercicio("Clínica", "intermedio")];
    const id = grupoCon([idDe(camila.correo)], [b, a, c]);
    const r = await verGrupo(tokenCamila, id);
    expect(r.status).toBe(200);
    expect(resumen(r.body.ruta.niveles)).toEqual([
      ["basico", true, 2],
      ["intermedio", false, 1],
    ]);
    expect(r.body.ruta.niveles[0].ejercicios.map((x: { titulo: string }) => x.titulo)).toEqual(["Hotel", "Biblioteca"]);
    expect(r.body.ruta).toMatchObject({ completados: 0, total: 3 });
    // Lo desbloqueado trae el comienzo del minimundo; lo bloqueado no adelanta nada.
    expect(r.body.ruta.niveles[0].ejercicios[0].extracto).toBe("Minimundo secreto de Hotel.");
    expect(r.body.ruta.niveles[1].ejercicios[0].extracto).toBeNull();
    expect(JSON.stringify(r.body)).not.toContain("Minimundo secreto de Clínica");
    expect((await abrir(tokenCamila, c)).status).toBe(404);
  });

  it("desbloquea el nivel siguiente al completar el anterior", async () => {
    const [a, b, c] = [ejercicio("Biblioteca", "basico"), ejercicio("Hotel", "basico"), ejercicio("Clínica", "intermedio")];
    const id = grupoCon([idDe(camila.correo)], [a, b, c]);
    await completar(tokenCamila, a);
    expect(resumen((await verGrupo(tokenCamila, id)).body.ruta.niveles)).toEqual([
      ["basico", true, 1],
      ["intermedio", false, 1],
    ]);
    await completar(tokenCamila, b);
    const ruta = (await verGrupo(tokenCamila, id)).body.ruta;
    expect(resumen(ruta.niveles)).toEqual([
      ["basico", true, 0],
      ["intermedio", true, 1],
    ]);
    expect(ruta.completados).toBe(2);
    expect((await abrir(tokenCamila, c)).status).toBe(200);
  });

  it("volver a un completado o desmarcarlo no vuelve a bloquear el nivel siguiente", async () => {
    const [a, c] = [ejercicio("Biblioteca", "basico"), ejercicio("Clínica", "intermedio")];
    const id = grupoCon([idDe(camila.correo)], [a, c]);
    // Marca y desmarca sin mirar la ruta entre medio: el desbloqueo queda registrado al marcar.
    await completar(tokenCamila, a);
    expect((await abrir(tokenCamila, a)).body.terminadoEn).toBeTruthy();
    await marcar(tokenCamila, a, false);
    const ruta = (await verGrupo(tokenCamila, id)).body.ruta;
    expect(resumen(ruta.niveles)).toEqual([
      ["basico", true, 1],
      ["intermedio", true, 1],
    ]);
    expect((await abrir(tokenCamila, c)).status).toBe(200);
  });

  it("agregar un ejercicio a un nivel completo no vuelve a bloquear el siguiente", async () => {
    const [a, c] = [ejercicio("Biblioteca", "basico"), ejercicio("Clínica", "intermedio")];
    const id = grupoCon([idDe(camila.correo)], [a, c]);
    await completar(tokenCamila, a);
    const nuevo = ejercicio("Hotel", "basico");
    db().prepare("INSERT INTO grupo_ejercicio (grupo_id, ejercicio_id, nivel, orden) VALUES (?, ?, 'basico', 5)").run(id, nuevo);
    expect(resumen((await verGrupo(tokenCamila, id)).body.ruta.niveles)).toEqual([
      ["basico", true, 1],
      ["intermedio", true, 1],
    ]);
  });

  it("el avance es individual", async () => {
    const [a, c] = [ejercicio("Biblioteca", "basico"), ejercicio("Clínica", "intermedio")];
    const id = grupoCon([idDe(camila.correo), idDe(tomas.correo)], [a, c]);
    await completar(tokenCamila, a);
    expect(resumen((await verGrupo(tokenTomas, id)).body.ruta.niveles)).toEqual([
      ["basico", true, 1],
      ["intermedio", false, 1],
    ]);
    expect((await abrir(tokenTomas, c)).status).toBe(404);
  });

  it("un ejercicio completado cuenta en todos los grupos que lo tienen", async () => {
    const [a, c] = [ejercicio("Biblioteca", "basico"), ejercicio("Clínica", "intermedio")];
    grupoCon([idDe(camila.correo)], [a], "Sección 1");
    const otro = grupoCon([idDe(camila.correo)], [a, c], "Sección 2");
    await completar(tokenCamila, a);
    expect(resumen((await verGrupo(tokenCamila, otro)).body.ruta.niveles)).toEqual([
      ["basico", true, 0],
      ["intermedio", true, 1],
    ]);
  });

  it("quien sale del grupo deja de poder abrir sus ejercicios, pero su solución se conserva", async () => {
    const a = ejercicio("Biblioteca", "basico");
    const id = grupoCon([idDe(camila.correo)], [a]);
    await abrir(tokenCamila, a);
    db().prepare("DELETE FROM pertenencia WHERE grupo_id = ?").run(id);
    expect((await abrir(tokenCamila, a)).status).toBe(404);
    expect((db().prepare("SELECT COUNT(*) AS n FROM diagrama").get() as { n: number }).n).toBe(1);
    expect(await misGrupos(tokenCamila)).toEqual([]);
  });
});
