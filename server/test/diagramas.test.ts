import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { grupoCon } from "./ayudantes.js";

const camila = { nombre: "Camila Rojas", correo: "camila@prueba.cl", contrasena: "Segura123" };
const tomas = { nombre: "Tomás Muñoz", correo: "tomas@prueba.cl", contrasena: "Segura456" };

/** Una entidad con su clave: lo mínimo para comprobar que el documento vuelve intacto. */
const contenido = {
  version: 1,
  nodos: [
    { id: "ent-1", tipo: "entidad", nombre: "Socio", x: 120.5, y: -40, debil: false },
    { id: "atr-1", tipo: "atributo", nombre: "rut", x: 60, y: -120, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
  ],
  aristas: [{ id: "con-1", tipo: "pertenencia", duenio: "ent-1", atributo: "atr-1" }],
};

let app: ReturnType<typeof crearApp>;
let tokenCamila: string;
let tokenTomas: string;

async function entrar(cuenta: typeof camila): Promise<string> {
  await request(app).post("/api/auth/registro").send(cuenta);
  return (await request(app).post("/api/auth/login").send({ correo: cuenta.correo, contrasena: cuenta.contrasena })).body.token;
}

function como(token: string, metodo: "get" | "post" | "put" | "delete", ruta = "") {
  return request(app)[metodo](`/api/diagramas${ruta}`).set("Authorization", `Bearer ${token}`);
}

async function crear(token: string, titulo = "Biblioteca"): Promise<number> {
  return (await como(token, "post").send({ titulo })).body.diagrama.id;
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenCamila = await entrar(camila);
  tokenTomas = await entrar(tomas);
});
afterEach(() => cerrarDb());

describe("HU-10 práctica libre", () => {
  it("exige sesión de estudiante", async () => {
    expect((await request(app).get("/api/diagramas")).status).toBe(401);
    const docente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
    expect((await como(docente, "get")).status).toBe(403);
  });

  it("crea varios diagramas vacíos, con enunciado opcional, y los lista", async () => {
    const r = await como(tokenCamila, "post").send({ titulo: "  Biblioteca  ", enunciado: "Socios y libros." });
    expect(r.status).toBe(201);
    expect(r.body.diagrama).toMatchObject({ titulo: "Biblioteca", enunciado: "Socios y libros.", ejercicioId: null, contenido: { nodos: [], aristas: [] } });
    await crear(tokenCamila, "Clínica");
    const lista = (await como(tokenCamila, "get")).body.diagramas;
    expect(lista).toHaveLength(2);
    expect(lista[0]).toMatchObject({ elementos: 0 });
  });

  it("exige título", async () => {
    const r = await como(tokenCamila, "post").send({ titulo: "   " });
    expect(r.status).toBe(400);
    expect(r.body.campos.titulo).toBeDefined();
  });

  it("elimina un diagrama propio", async () => {
    const id = await crear(tokenCamila);
    expect((await como(tokenCamila, "delete", `/${id}`)).status).toBe(204);
    expect((await como(tokenCamila, "get", `/${id}`)).status).toBe(404);
  });
});

describe("HU-09 guardar y recuperar", () => {
  it("guarda el contenido y lo recupera con posiciones y conexiones", async () => {
    const id = await crear(tokenCamila);
    const r = await como(tokenCamila, "put", `/${id}`).send({ contenido });
    expect(r.status).toBe(200);
    const recuperado = (await como(tokenCamila, "get", `/${id}`)).body.diagrama;
    expect(recuperado.contenido).toEqual(contenido);
    expect((await como(tokenCamila, "get")).body.diagramas[0].elementos).toBe(2);
  });

  it("conserva el tamaño elegido a mano y dónde se ancla cada conexión", async () => {
    const id = await crear(tokenCamila);
    const conDibujo = {
      ...contenido,
      nodos: [{ ...contenido.nodos[0], ancho: 180, alto: 64 }, contenido.nodos[1]],
      aristas: [{ ...contenido.aristas[0], anclaDuenio: { x: 0.5, y: 0 }, anclaAtributo: { x: 0.5, y: 1 } }],
    };
    expect((await como(tokenCamila, "put", `/${id}`).send({ contenido: conDibujo })).status).toBe(200);
    expect((await como(tokenCamila, "get", `/${id}`)).body.diagrama.contenido).toEqual(conDibujo);
    // Un ancla fuera de la figura no es válida.
    const fuera = { ...conDibujo, aristas: [{ ...conDibujo.aristas[0], anclaDuenio: { x: 1.5, y: 0 } }] };
    expect((await como(tokenCamila, "put", `/${id}`).send({ contenido: fuera })).status).toBe(400);
  });

  it("rechaza un documento que no sigue el esquema", async () => {
    const id = await crear(tokenCamila);
    const r = await como(tokenCamila, "put", `/${id}`).send({ contenido: { nodos: [{ id: "x", tipo: "tabla" }] } });
    expect(r.status).toBe(400);
  });

  it("rechaza un documento incoherente sin tocar lo guardado", async () => {
    const id = await crear(tokenCamila);
    await como(tokenCamila, "put", `/${id}`).send({ contenido });
    const roto = { ...contenido, aristas: [{ id: "con-1", tipo: "pertenencia", duenio: "no-existe", atributo: "atr-1" }] };
    expect((await como(tokenCamila, "put", `/${id}`).send({ contenido: roto })).status).toBe(400);
    const repetido = { ...contenido, nodos: [...contenido.nodos, { ...contenido.nodos[0] }] };
    expect((await como(tokenCamila, "put", `/${id}`).send({ contenido: repetido })).status).toBe(400);
    expect((await como(tokenCamila, "get", `/${id}`)).body.diagrama.contenido).toEqual(contenido);
  });

  it("aísla los diagramas de cada estudiante", async () => {
    const id = await crear(tokenCamila);
    expect((await como(tokenTomas, "get", `/${id}`)).status).toBe(404);
    expect((await como(tokenTomas, "put", `/${id}`).send({ contenido })).status).toBe(404);
    expect((await como(tokenTomas, "delete", `/${id}`)).status).toBe(404);
    expect((await como(tokenTomas, "get")).body.diagramas).toHaveLength(0);
    expect((await como(tokenCamila, "get", `/${id}`)).status).toBe(200);
  });

  it("no permite cambiar el título de una solución de ejercicio", async () => {
    const usuario = (db().prepare("SELECT id FROM usuario WHERE correo = ?").get(camila.correo) as { id: number }).id;
    const ejercicio = Number(db().prepare("INSERT INTO ejercicio (titulo, dificultad, estado) VALUES ('Aerolínea', 'basico', 'publicado')").run().lastInsertRowid);
    grupoCon([usuario], [ejercicio]);
    const id = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(usuario, ejercicio).lastInsertRowid);
    expect((await como(tokenCamila, "get", `/${id}`)).body.diagrama.titulo).toBe("Aerolínea");
    expect((await como(tokenCamila, "put", `/${id}`).send({ titulo: "Otro" })).status).toBe(400);
    expect((await como(tokenCamila, "put", `/${id}`).send({ contenido })).status).toBe(200);
    expect((await como(tokenCamila, "delete", `/${id}`)).status).toBe(400);
  });

  describe("último diagrama trabajado", () => {
    /** Fija la fecha de guardado: SQLite guarda segundos y las pruebas corren en el mismo. */
    const fechar = (id: number, fecha: string) => db().prepare("UPDATE diagrama SET actualizado_en = ? WHERE id = ?").run(fecha, id);
    const ultimo = async () => (await como(tokenCamila, "get", "/ultimo")).body.diagrama;

    it("es null si no ha trabajado en ningún diagrama", async () => {
      const r = await como(tokenCamila, "get", "/ultimo");
      expect(r.status).toBe(200);
      expect(r.body.diagrama).toBeNull();
    });

    it("elige el guardado más reciente, sea práctica libre o solución", async () => {
      const usuario = (db().prepare("SELECT id FROM usuario WHERE correo = ?").get(camila.correo) as { id: number }).id;
      const ejercicio = Number(db().prepare("INSERT INTO ejercicio (titulo, dificultad, estado) VALUES ('Aerolínea', 'basico', 'publicado')").run().lastInsertRowid);
      grupoCon([usuario], [ejercicio]);
      const practica = await crear(tokenCamila, "Clínica");
      const solucion = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id, contenido_json) VALUES (?, ?, ?)").run(usuario, ejercicio, JSON.stringify(contenido)).lastInsertRowid);
      fechar(practica, "2026-10-01 10:00:00");
      fechar(solucion, "2026-10-02 10:00:00");
      expect(await ultimo()).toMatchObject({ id: solucion, titulo: "Aerolínea", ejercicioId: ejercicio, contenido });
      fechar(practica, "2026-10-03 10:00:00");
      expect(await ultimo()).toMatchObject({ id: practica, titulo: "Clínica", ejercicioId: null });
    });

    it("no cuenta una solución vacía ni la de un ejercicio que ya no está disponible", async () => {
      const usuario = (db().prepare("SELECT id FROM usuario WHERE correo = ?").get(camila.correo) as { id: number }).id;
      const disponible = Number(db().prepare("INSERT INTO ejercicio (titulo, dificultad, estado) VALUES ('Aerolínea', 'basico', 'publicado')").run().lastInsertRowid);
      const retirado = Number(db().prepare("INSERT INTO ejercicio (titulo, dificultad, estado) VALUES ('Hotel', 'basico', 'borrador')").run().lastInsertRowid);
      grupoCon([usuario], [disponible]);
      const practica = await crear(tokenCamila, "Clínica");
      // Abrir el ejercicio crea la solución vacía: todavía no es trabajo.
      const vacia = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(usuario, disponible).lastInsertRowid);
      const huerfana = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id, contenido_json) VALUES (?, ?, ?)").run(usuario, retirado, JSON.stringify(contenido)).lastInsertRowid);
      fechar(practica, "2026-10-01 10:00:00");
      fechar(vacia, "2026-10-02 10:00:00");
      fechar(huerfana, "2026-10-03 10:00:00");
      expect((await ultimo()).id).toBe(practica);
    });

    it("solo ve los diagramas propios", async () => {
      await crear(tokenTomas, "Clínica");
      expect(await ultimo()).toBeNull();
    });
  });

  it("no guarda una solución si su ejercicio dejó de estar publicado", async () => {
    const usuario = (db().prepare("SELECT id FROM usuario WHERE correo = ?").get(camila.correo) as { id: number }).id;
    const ejercicio = Number(db().prepare("INSERT INTO ejercicio (titulo, estado) VALUES ('Aerolínea', 'borrador')").run().lastInsertRowid);
    const id = Number(db().prepare("INSERT INTO diagrama (usuario_id, ejercicio_id) VALUES (?, ?)").run(usuario, ejercicio).lastInsertRowid);
    const r = await como(tokenCamila, "put", `/${id}`).send({ contenido });
    expect(r.status).toBe(409);
    expect((await como(tokenCamila, "get", `/${id}`)).body.diagrama.contenido.nodos).toHaveLength(0);
  });
});
