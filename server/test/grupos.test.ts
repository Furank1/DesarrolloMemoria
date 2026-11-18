import { huecoEnRuta } from "@der/shared";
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

    await como("post", `/${id}/integrantes`).send({ usuarioIds: [idCamila] });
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
    await como("post", `/${a}/integrantes`).send({ usuarioIds: [idTomas] });
    const r = await como("post", `/${a}/integrantes`).send({ usuarioIds: [idCamila] });
    expect(r.status).toBe(201);
    expect(r.body.grupo.integrantes.map((i: { nombre: string }) => i.nombre)).toEqual(["Camila Rojas", "Tomás Muñoz"]);
    expect((await como("post", `/${b}/integrantes`).send({ usuarioIds: [idCamila] })).status).toBe(201);

    const quitado = await como("delete", `/${a}/integrantes/${idCamila}`);
    expect(quitado.body.grupo.integrantes).toHaveLength(1);
    expect((await como("delete", `/${a}/integrantes/${idCamila}`)).status).toBe(404);
    expect((await como("get", `/${b}`)).body.grupo.integrantes).toHaveLength(1);
  });

  it("no agrega dos veces al mismo estudiante, ni al docente, ni cuentas desactivadas", async () => {
    const id = await crear();
    await como("post", `/${id}/integrantes`).send({ usuarioIds: [idCamila] });
    const repetido = await como("post", `/${id}/integrantes`).send({ usuarioIds: [idCamila] });
    expect(repetido.status).toBe(409);
    expect(repetido.body.error).toContain("Camila Rojas");

    const idDocente = (db().prepare("SELECT id FROM usuario WHERE rol = 'docente'").get() as { id: number }).id;
    expect((await como("post", `/${id}/integrantes`).send({ usuarioIds: [idDocente] })).status).toBe(404);
    expect((await como("post", `/${id}/integrantes`).send({ usuarioIds: [9999] })).status).toBe(404);

    db().prepare("UPDATE usuario SET estado = 'desactivada' WHERE id = ?").run(idTomas);
    expect((await como("post", `/${id}/integrantes`).send({ usuarioIds: [idTomas] })).status).toBe(400);
  });

  it("agrega varios integrantes de una vez, o ninguno si alguno no se puede", async () => {
    const id = await crear();
    const r = await como("post", `/${id}/integrantes`).send({ usuarioIds: [idTomas, idCamila] });
    expect(r.status).toBe(201);
    expect(r.body.grupo.integrantes).toHaveLength(2);

    const otro = await crear("Sección 2");
    await como("post", `/${otro}/integrantes`).send({ usuarioIds: [idCamila] });
    const fallido = await como("post", `/${otro}/integrantes`).send({ usuarioIds: [idTomas, idCamila] });
    expect(fallido.status).toBe(409);
    expect(fallido.body.error).toContain("Camila Rojas");
    // Tomás venía antes en la lista, pero el lote no entra a medias.
    expect((await como("get", `/${otro}`)).body.grupo.integrantes).toHaveLength(1);

    expect((await como("post", `/${otro}/integrantes`).send({ usuarioIds: [] })).status).toBe(400);
    expect((await como("post", `/${otro}/integrantes`).send({ usuarioIds: [idTomas, idTomas] })).status).toBe(400);
  });

  it("quitar a un estudiante o eliminar el grupo conserva sus soluciones y retroalimentaciones", async () => {
    const id = await crear();
    await como("post", `/${id}/integrantes`).send({ usuarioIds: [idCamila] });
    const ejercicio = Number(db().prepare("INSERT INTO ejercicio (titulo) VALUES ('Biblioteca')").run().lastInsertRowid);
    const solucion = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(idCamila, ejercicio).lastInsertRowid);
    db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo) VALUES (?, '{}', 'ok', 'p', 'm')").run(solucion);

    await como("delete", `/${id}/integrantes/${idCamila}`);
    await como("delete", `/${id}`);
    const contar = (tabla: string) => (db().prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;
    expect([contar("diagrama"), contar("retroalimentacion")]).toEqual([1, 1]);
  });
});

/** Ejercicio listo para publicar, insertado directo en la base. */
function ejercicio(titulo: string, dificultad: string, estado = "publicado"): number {
  const referencia = { version: 1, nodos: [{ id: "r-1", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false }], aristas: [] };
  return Number(
    db()
      .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES (?, 'Minimundo.', ?, ?, ?)")
      .run(titulo, dificultad, JSON.stringify(referencia), estado).lastInsertRowid,
  );
}

type Nivel = { nivel: string; ejercicios: { titulo: string }[] };
const titulos = (ruta: Nivel[]) => Object.fromEntries(ruta.map((n) => [n.nivel, n.ejercicios.map((e) => e.titulo)]));

describe("HU-15 ruta del grupo", () => {
  it("un hueco es un nivel vacío entre otros dos con ejercicios", () => {
    expect(huecoEnRuta({ basico: 1, intermedio: 0, avanzado: 2 })).toBe("intermedio");
    expect(huecoEnRuta({ basico: 0, intermedio: 0, avanzado: 2 })).toBeNull();
    expect(huecoEnRuta({ basico: 3, intermedio: 0, avanzado: 0 })).toBeNull();
    expect(huecoEnRuta({ basico: 0, intermedio: 0, avanzado: 0 })).toBeNull();
  });

  it("asigna ejercicios publicados, agrupados por nivel y en orden de llegada", async () => {
    const id = await crear();
    const clinica = ejercicio("Clínica", "intermedio");
    const biblioteca = ejercicio("Biblioteca", "basico");
    const hotel = ejercicio("Hotel", "basico");
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [hotel] });
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] });
    const r = await como("post", `/${id}/ruta`).send({ ejercicioIds: [clinica] });
    expect(r.status).toBe(201);
    expect(titulos(r.body.grupo.ruta)).toEqual({ basico: ["Hotel", "Biblioteca"], intermedio: ["Clínica"], avanzado: [] });
    expect((await como("get")).body.grupos[0]).toMatchObject({ ejercicios: 3 });
  });

  it("solo asigna ejercicios publicados, y cada uno una vez por grupo", async () => {
    const id = await crear();
    const borrador = ejercicio("Borrador", "basico", "borrador");
    expect((await como("post", `/${id}/ruta`).send({ ejercicioIds: [borrador] })).status).toBe(400);
    expect((await como("post", `/${id}/ruta`).send({ ejercicioIds: [9999] })).status).toBe(404);
    const biblioteca = ejercicio("Biblioteca", "basico");
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] });
    expect((await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] })).status).toBe(409);
  });

  it("asigna varios de una vez: el hueco se revisa sobre la ruta que resulta del lote", async () => {
    const id = await crear();
    const biblioteca = ejercicio("Biblioteca", "basico");
    const clinica = ejercicio("Clínica", "intermedio");
    const aerolinea = ejercicio("Aerolínea", "avanzado");
    const hotel = ejercicio("Hotel", "basico");
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] });
    // Aerolínea sola dejaría Intermedio vacío; con Clínica en el mismo lote, no.
    const r = await como("post", `/${id}/ruta`).send({ ejercicioIds: [aerolinea, hotel, clinica] });
    expect(r.status).toBe(201);
    expect(titulos(r.body.grupo.ruta)).toEqual({ basico: ["Biblioteca", "Hotel"], intermedio: ["Clínica"], avanzado: ["Aerolínea"] });
  });

  it("un lote con un ejercicio inválido o que deja un hueco no asigna ninguno", async () => {
    const id = await crear();
    const biblioteca = ejercicio("Biblioteca", "basico");
    const aerolinea = ejercicio("Aerolínea", "avanzado");
    const borrador = ejercicio("Borrador", "basico", "borrador");
    expect((await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca, borrador] })).status).toBe(400);
    const hueco = await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca, aerolinea] });
    expect(hueco.status).toBe(409);
    expect(hueco.body.error).toContain("Intermedio");
    expect((await como("get", `/${id}`)).body.grupo.ejercicios).toBe(0);
  });

  it("un mismo ejercicio puede estar en varios grupos", async () => {
    const a = await crear("Sección 1");
    const b = await crear("Sección 2");
    const biblioteca = ejercicio("Biblioteca", "basico");
    expect((await como("post", `/${a}/ruta`).send({ ejercicioIds: [biblioteca] })).status).toBe(201);
    expect((await como("post", `/${b}/ruta`).send({ ejercicioIds: [biblioteca] })).status).toBe(201);
  });

  it("no deja un nivel vacío entre otros dos con ejercicios", async () => {
    const id = await crear();
    const biblioteca = ejercicio("Biblioteca", "basico");
    const clinica = ejercicio("Clínica", "intermedio");
    const aerolinea = ejercicio("Aerolínea", "avanzado");
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] });
    const hueco = await como("post", `/${id}/ruta`).send({ ejercicioIds: [aerolinea] });
    expect(hueco.status).toBe(409);
    expect(hueco.body.error).toContain("Intermedio");

    await como("post", `/${id}/ruta`).send({ ejercicioIds: [clinica] });
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [aerolinea] });
    expect((await como("delete", `/${id}/ruta/${clinica}`)).status).toBe(409);
    // Quitar el nivel de un extremo sí se puede.
    const r = await como("delete", `/${id}/ruta/${biblioteca}`);
    expect(r.status).toBe(200);
    expect(titulos(r.body.grupo.ruta)).toEqual({ basico: [], intermedio: ["Clínica"], avanzado: ["Aerolínea"] });
    expect((await como("delete", `/${id}/ruta/${biblioteca}`)).status).toBe(404);
  });

  it("al quitar un ejercicio informa las soluciones de los integrantes y las conserva", async () => {
    const id = await crear();
    await como("post", `/${id}/integrantes`).send({ usuarioIds: [idCamila] });
    const biblioteca = ejercicio("Biblioteca", "basico");
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] });
    db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(idCamila, biblioteca);
    // La solución de alguien que no integra el grupo no cuenta.
    db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(idTomas, biblioteca);
    expect((await como("get", `/${id}`)).body.grupo.ruta[0].ejercicios[0]).toMatchObject({ titulo: "Biblioteca", soluciones: 1 });

    await como("delete", `/${id}/ruta/${biblioteca}`);
    expect((db().prepare("SELECT COUNT(*) AS n FROM diagrama").get() as { n: number }).n).toBe(2);
  });

  it("reordena un nivel solo con exactamente sus ejercicios", async () => {
    const id = await crear();
    const [a, b, c] = [ejercicio("A", "basico"), ejercicio("B", "basico"), ejercicio("C", "intermedio")];
    for (const e of [a, b, c]) await como("post", `/${id}/ruta`).send({ ejercicioIds: [e] });
    const r = await como("put", `/${id}/ruta/orden`).send({ nivel: "basico", ejercicios: [b, a] });
    expect(r.status).toBe(200);
    expect(titulos(r.body.grupo.ruta).basico).toEqual(["B", "A"]);
    expect((await como("put", `/${id}/ruta/orden`).send({ nivel: "basico", ejercicios: [b, c] })).status).toBe(400);
    expect((await como("put", `/${id}/ruta/orden`).send({ nivel: "basico", ejercicios: [b] })).status).toBe(400);
    expect((await como("put", `/${id}/ruta/orden`).send({ nivel: "basico", ejercicios: [a, a] })).status).toBe(400);
  });

  it("no despublica un ejercicio que está en una ruta", async () => {
    const id = await crear("Sección 1");
    const biblioteca = ejercicio("Biblioteca", "basico");
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [biblioteca] });
    const r = await request(app).patch(`/api/ejercicios/${biblioteca}/estado`).set("Authorization", `Bearer ${tokenDocente}`).send({ estado: "borrador" });
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("Sección 1");
  });

  it("cambiar la dificultad mueve el ejercicio de nivel, salvo que deje un hueco", async () => {
    const id = await crear();
    const [a, b, c] = [ejercicio("A", "basico"), ejercicio("B", "intermedio"), ejercicio("C", "avanzado")];
    for (const e of [a, b, c]) await como("post", `/${id}/ruta`).send({ ejercicioIds: [e] });
    const editar = (ejercicioId: number, dificultad: string) =>
      request(app).put(`/api/ejercicios/${ejercicioId}`).set("Authorization", `Bearer ${tokenDocente}`).send({ dificultad });

    expect((await editar(b, "avanzado")).status).toBe(409);
    expect((await editar(a, "intermedio")).status).toBe(200);
    const ruta = (await como("get", `/${id}`)).body.grupo.ruta;
    expect(titulos(ruta)).toEqual({ basico: [], intermedio: ["B", "A"], avanzado: ["C"] });
    expect((db().prepare("SELECT nivel FROM grupo_ejercicio WHERE ejercicio_id = ?").get(a) as { nivel: string }).nivel).toBe("intermedio");
  });

  it("es exclusiva del docente", async () => {
    const id = await crear();
    const estudiante = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    const biblioteca = ejercicio("Biblioteca", "basico");
    const r = await request(app).post(`/api/grupos/${id}/ruta`).set("Authorization", `Bearer ${estudiante}`).send({ ejercicioIds: [biblioteca] });
    expect(r.status).toBe(403);
  });
});

describe("HU-17 avance del grupo", () => {
  async function preparar() {
    const id = await crear();
    await como("post", `/${id}/integrantes`).send({ usuarioIds: [idCamila] });
    await como("post", `/${id}/integrantes`).send({ usuarioIds: [idTomas] });
    const [a, b] = [ejercicio("Biblioteca", "basico"), ejercicio("Clínica", "intermedio")];
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [a] });
    await como("post", `/${id}/ruta`).send({ ejercicioIds: [b] });
    const tokenCamila = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    const resolver = (ruta: string) => request(app).post(`/api/resolucion${ruta}`).set("Authorization", `Bearer ${tokenCamila}`);
    const { diagrama } = (await resolver(`/${a}`)).body;
    const contenido = { version: 1, nodos: [{ id: "e1", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false }], aristas: [] };
    await request(app).put(`/api/diagramas/${diagrama.id}`).set("Authorization", `Bearer ${tokenCamila}`).send({ contenido });
    await request(app).put(`/api/resolucion/${a}/terminado`).set("Authorization", `Bearer ${tokenCamila}`).send({ terminado: true });
    // Una retroalimentación que el docente no debe ver.
    db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo) VALUES (?, '{}', 'Pista privada', 'p', 'm')").run(diagrama.id);
    return { id, a, b };
  }

  it("muestra por integrante el nivel y los completados, y por ejercicio cuántos lo completaron", async () => {
    const { id, a, b } = await preparar();
    const r = await como("get", `/${id}/avance`);
    expect(r.status).toBe(200);
    const [deCamila, deTomas] = r.body.avance.integrantes;
    expect(deCamila).toMatchObject({ nombre: "Camila Rojas", nivel: "intermedio", completados: 1, estados: { [a]: "terminado", [b]: "sin-empezar" } });
    expect(deTomas).toMatchObject({ nombre: "Tomás Muñoz", nivel: "basico", completados: 0, ultimaActividad: null });
    expect(deCamila.ultimaActividad).toEqual(expect.any(String));
    expect(r.body.avance.ejercicios).toEqual([
      { id: a, titulo: "Biblioteca", nivel: "basico", completados: 1 },
      { id: b, titulo: "Clínica", nivel: "intermedio", completados: 0 },
    ]);
    expect(JSON.stringify(r.body)).not.toContain("Pista privada");
  });

  it("abre la solución de un integrante sin su historial de retroalimentaciones", async () => {
    const { id, a } = await preparar();
    const r = await como("get", `/${id}/integrantes/${idCamila}/soluciones/${a}`);
    expect(r.status).toBe(200);
    expect(r.body.solucion).toMatchObject({ integrante: { nombre: "Camila Rojas" }, ejercicio: { titulo: "Biblioteca" }, contenido: { nodos: [{ nombre: "Socio" }] } });
    expect(r.body.solucion.terminadoEn).toBeTruthy();
    expect(JSON.stringify(r.body)).not.toContain("Pista privada");
  });

  it("no abre soluciones fuera del grupo o de su ruta, ni las que no existen", async () => {
    const { id, a, b } = await preparar();
    const otro = await crear("Sección 2");
    expect((await como("get", `/${otro}/integrantes/${idCamila}/soluciones/${a}`)).status).toBe(404);
    const fuera = ejercicio("Hotel", "basico");
    expect((await como("get", `/${id}/integrantes/${idCamila}/soluciones/${fuera}`)).status).toBe(404);
    expect((await como("get", `/${id}/integrantes/${idTomas}/soluciones/${a}`)).status).toBe(404);
    expect((await como("get", `/${id}/integrantes/${idCamila}/soluciones/${b}`)).status).toBe(404);
  });

  it("es exclusivo del docente", async () => {
    const { id } = await preparar();
    const estudiante = (await request(app).post("/api/auth/login").send({ correo: camila.correo, contrasena: camila.contrasena })).body.token;
    expect((await request(app).get(`/api/grupos/${id}/avance`).set("Authorization", `Bearer ${estudiante}`)).status).toBe(403);
  });
});
