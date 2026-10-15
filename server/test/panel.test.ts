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

function ejercicio(titulo: string, dificultad: string, estado = "publicado"): number {
  return Number(
    db()
      .prepare("INSERT INTO ejercicio (titulo, minimundo, dificultad, referencia_json, estado) VALUES (?, 'Minimundo.', ?, '{}', ?)")
      .run(titulo, dificultad, estado).lastInsertRowid,
  );
}

/** Una solución con o sin elementos, terminada o no, tocada por última vez hace `dias` días. */
function solucion(usuario: number, ejercicioId: number, { dias = 0, terminada = false, vacia = false } = {}): number {
  const contenido = vacia ? '{"nodos":[],"aristas":[]}' : '{"nodos":[{"id":"a"}],"aristas":[]}';
  const fecha = haceDias(dias);
  return Number(
    db()
      .prepare("INSERT INTO diagrama (usuario_id, ejercicio_id, contenido_json, terminado_en, actualizado_en) VALUES (?, ?, ?, ?, ?)")
      .run(usuario, ejercicioId, contenido, terminada ? fecha : null, fecha).lastInsertRowid,
  );
}

const entroHace = (grupo: number, usuario: number, dias: number) =>
  db().prepare("UPDATE pertenencia SET agregado_en = ? WHERE grupo_id = ? AND usuario_id = ?").run(haceDias(dias), grupo, usuario);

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

  it("señala estudiantes sin grupo, rutas vacías y borradores", async () => {
    const camila = await estudiante("Camila");
    await estudiante("Tomás");
    const ines = await estudiante("Inés");
    db().prepare("UPDATE usuario SET estado = 'desactivada' WHERE id = ?").run(ines);
    grupoCon([camila], [], "Taller");
    grupoCon([], [], "Sin nadie");
    ejercicio("Biblioteca", "basico", "borrador");

    const { atencion } = await panel();
    // Una cuenta desactivada no puede entrar: no es un pendiente.
    expect(atencion.sinGrupo.map((e: { nombre: string }) => e.nombre)).toEqual(["Tomás"]);
    expect(atencion.rutasVacias).toEqual([expect.objectContaining({ nombre: "Taller", integrantes: 1 })]);
    expect(atencion.borradores.map((e: { titulo: string }) => e.titulo)).toEqual(["Biblioteca"]);
    expect(atencion.sinActividad).toEqual([]);
  });

  it("señala a quien lleva días sin tocar la ruta, salvo si la terminó o recién entró al grupo", async () => {
    const [ana, beto, caro, dani, eli] = await Promise.all(["Ana", "Beto", "Caro", "Dani", "Eli"].map(estudiante));
    const e1 = ejercicio("Taller mecánico", "basico");
    const e2 = ejercicio("Hospital", "intermedio");
    const grupo = grupoCon([ana!, beto!, caro!, dani!, eli!], [e1, e2], "Sección 1");
    for (const u of [ana!, beto!, caro!, dani!]) entroHace(grupo, u, 30);
    solucion(ana!, e1, { dias: 10 }); // sin actividad
    solucion(beto!, e1, { dias: 2 }); // trabajó esta semana
    solucion(caro!, e1, { dias: 20, terminada: true });
    solucion(caro!, e2, { dias: 20, terminada: true }); // terminó la ruta
    // Dani nunca empezó y entró hace un mes; Eli entró hoy.

    const { atencion, grupos } = await panel();
    expect(atencion.sinActividad).toHaveLength(1);
    expect(atencion.sinActividad[0].grupo.nombre).toBe("Sección 1");
    expect(atencion.sinActividad[0].estudiantes).toEqual([
      { id: ana, nombre: "Ana", ultimaActividad: expect.any(String) },
      { id: dani, nombre: "Dani", ultimaActividad: null },
    ]);
    expect(grupos[0]).toMatchObject({ integrantes: 5, ejercicios: 2, activos: 1 });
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

  it("ordena los ejercicios trabados por soluciones sin terminar", async () => {
    const alumnos = await Promise.all(["Ana", "Beto", "Caro"].map(estudiante));
    const facil = ejercicio("Fácil", "basico");
    const dificil = ejercicio("Difícil", "basico");
    const fueraDeRuta = ejercicio("Fuera de ruta", "basico");
    grupoCon(alumnos, [facil, dificil]);
    alumnos.forEach((u, i) => solucion(u, dificil, { terminada: i === 0 }));
    solucion(alumnos[0]!, facil, { terminada: true });
    solucion(alumnos[1]!, facil);
    solucion(alumnos[2]!, facil, { vacia: true }); // abierto sin dibujar: no cuenta como empezado
    solucion(alumnos[0]!, fueraDeRuta);

    const { trabados } = await panel();
    expect(trabados).toEqual([
      { id: dificil, titulo: "Difícil", dificultad: "basico", empezados: 3, terminados: 1 },
      { id: facil, titulo: "Fácil", dificultad: "basico", empezados: 2, terminados: 1 },
    ]);
  });

  it("compara la actividad de la última semana con la anterior", async () => {
    const [ana, beto] = await Promise.all(["Ana", "Beto"].map(estudiante));
    const e1 = ejercicio("Taller mecánico", "basico");
    const e2 = ejercicio("Hospital", "intermedio");
    const grupo = grupoCon([ana!, beto!], [e1, e2]);
    solucion(ana!, e1, { dias: 1, terminada: true });
    const pidio = solucion(beto!, e1, { dias: 9, terminada: true });
    db().prepare("INSERT INTO retroalimentacion (diagrama_id, instantanea_json, texto, proveedor, modelo, creado_en) VALUES (?, '{}', '', 'p', 'm', ?)").run(pidio, haceDias(9));
    const desbloqueo = db().prepare("INSERT INTO nivel_desbloqueado (grupo_id, usuario_id, nivel, desbloqueado_en) VALUES (?, ?, ?, ?)");
    // El primer nivel de la ruta se registra solo, sin haber logrado nada: no cuenta.
    for (const [usuario, dias] of [[ana, 1], [beto, 9]] as const) {
      desbloqueo.run(grupo, usuario, "basico", haceDias(dias));
      desbloqueo.run(grupo, usuario, "intermedio", haceDias(dias));
    }

    const { semana } = await panel();
    expect(semana).toEqual({
      completados: { actual: 1, anterior: 1 },
      niveles: { actual: 1, anterior: 1 },
      estudiantesActivos: { actual: 1, anterior: 1 },
      retroalimentaciones: { actual: 0, anterior: 1 },
    });
  });
});
