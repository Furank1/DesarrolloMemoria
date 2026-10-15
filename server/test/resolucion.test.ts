import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { grupoCon, idDe } from "./ayudantes.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const tomas = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };

/** Referencia del docente con un nombre que el estudiante no debe ver: "Ejemplar". */
const referencia = {
  version: 1,
  nodos: [
    { id: "r-1", tipo: "entidad", nombre: "Ejemplar", x: 0, y: 0, debil: false },
    { id: "r-2", tipo: "atributo", nombre: "codigoSecreto", x: 0, y: -80, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
  ],
  aristas: [{ id: "r-3", tipo: "pertenencia", duenio: "r-1", atributo: "r-2" }],
};
const contenido = {
  version: 1,
  nodos: [{ id: "e-1", tipo: "entidad", nombre: "Libro", x: 10, y: 10, debil: false }],
  aristas: [],
};

let app: ReturnType<typeof crearApp>;
let tokenCamila: string;
let tokenTomas: string;

async function entrar(cuenta: typeof camila): Promise<string> {
  await request(app).post("/api/auth/registro").send(cuenta);
  return (await request(app).post("/api/auth/login").send({ correo: cuenta.correo, contrasena: cuenta.contrasena })).body.token;
}

function como(token: string, metodo: "get" | "post" | "put", ruta = "") {
  return request(app)[metodo](`/api/resolucion${ruta}`).set("Authorization", `Bearer ${token}`);
}

function ejercicio(titulo: string, dificultad: string, estado = "publicado"): number {
  return Number(
    db()
      .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES (?, ?, ?, ?, ?)")
      .run(titulo, `Minimundo de ${titulo}.`, dificultad, JSON.stringify(referencia), estado).lastInsertRowid,
  );
}

/** Estado del primer ejercicio de la ruta del primer grupo, como lo ve el estudiante (HU-16). */
async function estadoEnRuta(token: string): Promise<string> {
  const r = await request(app).get("/api/progresion").set("Authorization", `Bearer ${token}`);
  return r.body.grupos[0].niveles[0].ejercicios[0].estado;
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenCamila = await entrar(camila);
  tokenTomas = await entrar(tomas);
});
afterEach(() => cerrarDb());

describe("HU-13 resolver un ejercicio", () => {
  it("exige sesión de estudiante", async () => {
    const id = ejercicio("Biblioteca", "basico");
    expect((await request(app).post(`/api/resolucion/${id}`)).status).toBe(401);
    const docente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
    expect((await como(docente, "post", `/${id}`)).status).toBe(403);
  });

  it("no da acceso a un ejercicio publicado que no está en la ruta de sus grupos", async () => {
    const id = ejercicio("Biblioteca", "basico");
    expect((await como(tokenCamila, "post", `/${id}`)).status).toBe(404);
    // Estar en la ruta de un grupo ajeno tampoco basta.
    grupoCon([idDe(tomas.correo)], [id]);
    expect((await como(tokenCamila, "post", `/${id}`)).status).toBe(404);
    expect((await como(tokenTomas, "post", `/${id}`)).status).toBe(200);
  });

  it("abre el ejercicio sin el diagrama de referencia y crea la solución una sola vez", async () => {
    const id = ejercicio("Biblioteca", "basico");
    grupoCon([idDe(camila.correo)], [id]);
    const r = await como(tokenCamila, "post", `/${id}`);
    expect(r.status).toBe(200);
    expect(r.body.ejercicio).toEqual({ id, titulo: "Biblioteca", minimundo: "Minimundo de Biblioteca.", dificultad: "basico" });
    expect(r.body.diagrama).toMatchObject({ titulo: "Biblioteca", ejercicioId: id, contenido: { nodos: [] } });
    expect(r.body.terminadoEn).toBeNull();
    const texto = JSON.stringify(r.body);
    expect(texto).not.toContain("Ejemplar");
    expect(texto).not.toContain("codigoSecreto");
    expect(texto).not.toContain("referencia");

    const otra = await como(tokenCamila, "post", `/${id}`);
    expect(otra.body.diagrama.id).toBe(r.body.diagrama.id);
    expect((db().prepare("SELECT COUNT(*) AS n FROM diagrama").get() as { n: number }).n).toBe(1);
    expect(JSON.stringify((await request(app).get("/api/progresion").set("Authorization", `Bearer ${tokenCamila}`)).body)).not.toContain("Ejemplar");
  });

  it("guarda la solución con la API de diagramas y la marca como terminada", async () => {
    const id = ejercicio("Biblioteca", "basico");
    grupoCon([idDe(camila.correo)], [id]);
    const { diagrama } = (await como(tokenCamila, "post", `/${id}`)).body;
    const guardado = await request(app).put(`/api/diagramas/${diagrama.id}`).set("Authorization", `Bearer ${tokenCamila}`).send({ contenido });
    expect(guardado.status).toBe(200);
    expect(await estadoEnRuta(tokenCamila)).toBe("en-curso");

    const marcado = await como(tokenCamila, "put", `/${id}/terminado`).send({ terminado: true });
    expect(marcado.status).toBe(200);
    expect(marcado.body.terminadoEn).toBeTruthy();
    expect(await estadoEnRuta(tokenCamila)).toBe("terminado");
    expect((await como(tokenCamila, "post", `/${id}`)).body.terminadoEn).toBeTruthy();

    expect((await como(tokenCamila, "put", `/${id}/terminado`).send({ terminado: false })).body.terminadoEn).toBeNull();
    expect(await estadoEnRuta(tokenCamila)).toBe("en-curso");
  });

  it("no da acceso a un ejercicio sin publicar ni inexistente", async () => {
    const borrador = ejercicio("Borrador", "basico", "borrador");
    grupoCon([idDe(camila.correo)], [borrador]);
    expect((await como(tokenCamila, "post", `/${borrador}`)).status).toBe(404);
    expect((await como(tokenCamila, "post", "/9999")).status).toBe(404);
    expect((await como(tokenCamila, "post", "/abc")).status).toBe(404);
    expect((await como(tokenCamila, "put", `/${borrador}/terminado`).send({ terminado: true })).status).toBe(404);
  });

  it("cada estudiante tiene su propia solución", async () => {
    const id = ejercicio("Biblioteca", "basico");
    grupoCon([idDe(camila.correo), idDe(tomas.correo)], [id]);
    const deCamila = (await como(tokenCamila, "post", `/${id}`)).body.diagrama.id;
    const deTomas = (await como(tokenTomas, "post", `/${id}`)).body.diagrama.id;
    expect(deTomas).not.toBe(deCamila);
    expect((await request(app).get(`/api/diagramas/${deCamila}`).set("Authorization", `Bearer ${tokenTomas}`)).status).toBe(404);
    // Marcar sin haber abierto el ejercicio no crea nada.
    const otro = ejercicio("Clínica", "intermedio");
    expect((await como(tokenTomas, "put", `/${otro}/terminado`).send({ terminado: true })).status).toBe(404);
  });
});
