import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";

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

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenCamila = await entrar(camila);
  tokenTomas = await entrar(tomas);
});
afterEach(() => cerrarDb());

describe("HU-13 resolver un ejercicio", () => {
  it("exige sesión de estudiante", async () => {
    expect((await request(app).get("/api/resolucion")).status).toBe(401);
    const docente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
    expect((await como(docente, "get")).status).toBe(403);
  });

  it("lista solo los publicados, ordenados por dificultad", async () => {
    ejercicio("Clínica", "intermedio");
    ejercicio("Biblioteca", "basico");
    ejercicio("Borrador", "basico", "borrador");
    const r = await como(tokenCamila, "get");
    expect(r.status).toBe(200);
    expect(r.body.ejercicios.map((e: { titulo: string }) => e.titulo)).toEqual(["Biblioteca", "Clínica"]);
    expect(r.body.ejercicios[0]).toMatchObject({ estado: "sin-empezar", actualizadoEn: null, retroalimentaciones: 0 });
  });

  it("abre el ejercicio sin el diagrama de referencia y crea la solución una sola vez", async () => {
    const id = ejercicio("Biblioteca", "basico");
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
    expect(JSON.stringify((await como(tokenCamila, "get")).body)).not.toContain("Ejemplar");
  });

  it("guarda la solución con la API de diagramas y la marca como terminada", async () => {
    const id = ejercicio("Biblioteca", "basico");
    const { diagrama } = (await como(tokenCamila, "post", `/${id}`)).body;
    const guardado = await request(app).put(`/api/diagramas/${diagrama.id}`).set("Authorization", `Bearer ${tokenCamila}`).send({ contenido });
    expect(guardado.status).toBe(200);
    expect((await como(tokenCamila, "get")).body.ejercicios[0].estado).toBe("en-curso");

    const marcado = await como(tokenCamila, "put", `/${id}/terminado`).send({ terminado: true });
    expect(marcado.status).toBe(200);
    expect(marcado.body.terminadoEn).toBeTruthy();
    expect((await como(tokenCamila, "get")).body.ejercicios[0].estado).toBe("terminado");
    expect((await como(tokenCamila, "post", `/${id}`)).body.terminadoEn).toBeTruthy();

    expect((await como(tokenCamila, "put", `/${id}/terminado`).send({ terminado: false })).body.terminadoEn).toBeNull();
    expect((await como(tokenCamila, "get")).body.ejercicios[0].estado).toBe("en-curso");
  });

  it("no da acceso a un ejercicio sin publicar ni inexistente", async () => {
    const borrador = ejercicio("Borrador", "basico", "borrador");
    expect((await como(tokenCamila, "post", `/${borrador}`)).status).toBe(404);
    expect((await como(tokenCamila, "post", "/9999")).status).toBe(404);
    expect((await como(tokenCamila, "post", "/abc")).status).toBe(404);
    expect((await como(tokenCamila, "put", `/${borrador}/terminado`).send({ terminado: true })).status).toBe(404);
  });

  it("cada estudiante tiene su propia solución", async () => {
    const id = ejercicio("Biblioteca", "basico");
    const deCamila = (await como(tokenCamila, "post", `/${id}`)).body.diagrama.id;
    const deTomas = (await como(tokenTomas, "post", `/${id}`)).body.diagrama.id;
    expect(deTomas).not.toBe(deCamila);
    expect((await request(app).get(`/api/diagramas/${deCamila}`).set("Authorization", `Bearer ${tokenTomas}`)).status).toBe(404);
    // Marcar sin haber abierto el ejercicio no crea nada.
    const otro = ejercicio("Clínica", "intermedio");
    expect((await como(tokenTomas, "put", `/${otro}/terminado`).send({ terminado: true })).status).toBe(404);
  });
});
