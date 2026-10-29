import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";
import { cerrarDb, db } from "../src/db/conexion.js";
import { asegurarDocente } from "../src/db/semilla.js";
import { grupoCon } from "./ayudantes.js";

let app: ReturnType<typeof crearApp>;
let tokenDocente: string;

const panel = async () => (await request(app).get("/api/panel").set("Authorization", `Bearer ${tokenDocente}`)).body.panel;

/** Fecha en el formato de datetime('now'), corrida unos días hacia atrás. */
const haceDias = (dias: number) => (db().prepare("SELECT datetime('now', ?) AS f").get(`-${dias} days`) as { f: string }).f;

async function estudiante(nombre: string): Promise<number> {
  const correo = `${nombre.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()}@prueba.cl`;
  return (await request(app).post("/api/auth/registro").send({ nombre, correo, contrasena: "Segura123" })).body.usuario.id;
}

function ejercicio(titulo: string, dificultad: string): number {
  return Number(
    db()
      .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES (?, 'Minimundo.', ?, '{}', 'publicado')")
      .run(titulo, dificultad).lastInsertRowid,
  );
}

/** Una solución con un elemento, terminada o no, tocada por última vez hace `dias` días. */
function solucion(usuario: number, ejercicioId: number, { dias = 0, terminada = false } = {}): number {
  const contenido = '{"nodos":[{"id":"a"}],"aristas":[]}';
  const fecha = haceDias(dias);
  return Number(
    db()
      .prepare("INSERT INTO diagrama (usuario_id, ejercicio_id, contenido_json, terminado_en, actualizado_en) VALUES (?, ?, ?, ?, ?)")
      .run(usuario, ejercicioId, contenido, terminada ? fecha : null, fecha).lastInsertRowid,
  );
}

beforeEach(async () => {
  asegurarDocente(db());
  app = crearApp();
  tokenDocente = (await request(app).post("/api/auth/login").send({ correo: "docente@prueba.cl", contrasena: "Docente123" })).body.token;
});
afterEach(() => cerrarDb());

describe("Panel del docente", () => {
  it("es exclusivo del docente", async () => {
    await estudiante("Camila");
    const token = (await request(app).post("/api/auth/login").send({ correo: "camila@prueba.cl", contrasena: "Segura123" })).body.token;
    expect((await request(app).get("/api/panel").set("Authorization", `Bearer ${token}`)).status).toBe(403);
  });

  it("cuenta como activos del grupo solo a quienes tocaron su ruta en la última semana", async () => {
    const [ana, beto, caro, dani] = await Promise.all(["Ana", "Beto", "Caro", "Dani"].map(estudiante));
    const e1 = ejercicio("Taller mecánico", "basico");
    const e2 = ejercicio("Hospital", "intermedio");
    const fueraDeRuta = ejercicio("Fuera de ruta", "basico");
    grupoCon([ana!, beto!, caro!, dani!], [e1, e2], "Sección 1");
    solucion(ana!, e1, { dias: 10 }); // hace más de una semana
    solucion(beto!, e1, { dias: 2 }); // trabajó esta semana
    solucion(caro!, fueraDeRuta, { dias: 1 }); // trabajó, pero fuera de la ruta
    // Dani nunca empezó.

    const { grupos } = await panel();
    expect(grupos[0]).toMatchObject({ integrantes: 4, ejercicios: 2, activos: 1 });
  });

  it("resume el avance y el nivel alcanzado de cada grupo", async () => {
    const [ana, beto] = await Promise.all(["Ana", "Beto"].map(estudiante));
    const e1 = ejercicio("Taller mecánico", "basico");
    const e2 = ejercicio("Hospital", "intermedio");
    grupoCon([ana!, beto!], [e1, e2], "Sección 1");
    grupoCon([], [], "Vacío");
    solucion(ana!, e1, { terminada: true });

    const { grupos } = await panel();
    expect(grupos.map((g: { nombre: string }) => g.nombre)).toEqual(["Sección 1", "Vacío"]);
    expect(grupos[0]).toMatchObject({
      avance: 0.25,
      porNivel: [
        { nivel: "basico", integrantes: 1 },
        { nivel: "intermedio", integrantes: 1 },
      ],
    });
    expect(grupos[1]).toMatchObject({ avance: null, porNivel: [] });
  });

  it("compara la actividad de la última semana con la anterior", async () => {
    const [ana, beto] = await Promise.all(["Ana", "Beto"].map(estudiante));
    const e1 = ejercicio("Taller mecánico", "basico");
    const e2 = ejercicio("Hospital", "intermedio");
    grupoCon([ana!, beto!], [e1, e2]);
    solucion(ana!, e1, { dias: 1, terminada: true });
    const pidio = solucion(beto!, e1, { dias: 9, terminada: true });
    db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo, creado_en) VALUES (?, '{}', '', 'p', 'm', ?)").run(pidio, haceDias(9));

    const { semana } = await panel();
    expect(semana).toEqual({
      estudiantesActivos: { actual: 1, anterior: 1 },
      completados: { actual: 1, anterior: 1 },
      retroalimentaciones: { actual: 0, anterior: 1 },
    });
  });
});
