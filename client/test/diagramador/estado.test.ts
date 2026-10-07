import { Diagrama, type Ancla } from "@der/shared";
import { describe, expect, it } from "vitest";
import { crearEstado } from "../../src/diagramador/estado";

describe("HU-06 estado del diagramador", () => {
  it("un elemento nuevo aparece seleccionado y en edición de nombre", () => {
    const e = crearEstado();
    const id = e.getState().agregar("entidad", { respaldo: { x: 100, y: 100 } });
    const s = e.getState();
    expect(s.editandoId).toBe(id);
    expect(s.nodos).toHaveLength(1);
    expect(s.nodos[0]).toMatchObject({ type: "entidad", selected: true, data: { nombre: "Entidad", debil: false } });
  });

  it("no repite nombres por defecto", () => {
    const e = crearEstado();
    e.getState().agregar("entidad");
    e.getState().agregar("entidad");
    expect(e.getState().nodos.map((n) => n.data.nombre)).toEqual(["Entidad", "Entidad 2"]);
  });

  it("con una entidad como ancla, un atributo nuevo queda conectado y la entidad sigue seleccionada", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const rut = e.getState().agregar("atributo-clave", { anclaId: socio });
    const s = e.getState();
    expect(s.aristas).toHaveLength(1);
    expect(s.aristas[0]).toMatchObject({ source: socio, target: rut, data: { tipo: "pertenencia" } });
    expect(s.nodos.find((n) => n.id === socio)?.selected).toBe(true);
    expect(s.nodos.find((n) => n.id === rut)?.selected).toBe(false);
    // Queda cerca de la entidad, no encima.
    const p = s.nodos.find((n) => n.id === rut)!.position;
    expect(Math.hypot(p.x, p.y)).toBeGreaterThan(60);
    expect(Math.hypot(p.x, p.y)).toBeLessThan(260);
  });

  it("encadena entidad → relación → entidad y deja seleccionada la última", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const presta = e.getState().agregar("relacion", { anclaId: socio });
    const libro = e.getState().agregar("entidad", { anclaId: presta });
    const s = e.getState();
    expect(s.aristas.map((a) => [a.source, a.target])).toEqual([
      [presta, socio],
      [presta, libro],
    ]);
    expect(s.nodos.find((n) => n.id === libro)?.selected).toBe(true);
  });

  it("si la notación no lo permite, lo nuevo no se conecta al ancla", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    e.getState().agregar("entidad", { anclaId: socio, respaldo: { x: 0, y: 0 } });
    expect(e.getState().aristas).toHaveLength(0);
  });

  it("rechaza una conexión inválida con su motivo y sin crear la arista", () => {
    const e = crearEstado();
    const a = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const b = e.getState().agregar("entidad", { posicion: { x: 300, y: 0 } });
    const r = e.getState().conectar(a, b);
    expect(r.ok).toBe(false);
    expect(e.getState().aristas).toHaveLength(0);
  });

  it("al conectar, marca como destinos válidos solo los elementos compatibles", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const libro = e.getState().agregar("entidad", { posicion: { x: 400, y: 0 } });
    const presta = e.getState().agregar("relacion", { posicion: { x: 200, y: 0 } });
    e.getState().iniciarConexion(socio);
    expect([...(e.getState().destinosValidos ?? [])]).toEqual([presta]);
    expect(e.getState().destinosValidos?.has(libro)).toBe(false);
    e.getState().terminarConexion();
    expect(e.getState().destinosValidos).toBeNull();
  });

  it("el documento pasa ida y vuelta y cumple el esquema compartido", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const presta = e.getState().agregar("relacion", { anclaId: socio });
    e.getState().agregar("atributo-clave", { anclaId: socio });
    const arista = e.getState().aristas.find((a) => a.source === presta)!;
    e.getState().actualizarArista(arista.id, { participacion: "total", cardinalidad: "1", rol: "socio" });

    const doc = e.getState().documento();
    expect(Diagrama.parse(doc)).toEqual(doc);
    expect(doc.aristas.find((a) => a.tipo === "participacion")).toMatchObject({ relacion: presta, entidad: socio, participacion: "total", cardinalidad: "1", rol: "socio" });

    const copia = crearEstado(doc);
    expect(copia.getState().documento()).toEqual(doc);
  });
});

describe("anclas de las conexiones", () => {
  const arriba = { x: 0.5, y: 0 };
  const abajo = { x: 0.5, y: 1 };

  it("al conectar desde la entidad, cada ancla queda con su elemento aunque la arista se normalice", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 200 } });
    const presta = e.getState().agregar("relacion", { posicion: { x: 0, y: 0 } });
    e.getState().conectar(socio, presta, { a: arriba, b: abajo });
    const doc = e.getState().documento();
    expect(doc.aristas[0]).toMatchObject({ relacion: presta, entidad: socio, anclaRelacion: abajo, anclaEntidad: arriba });
    expect(Diagrama.parse(doc)).toEqual(doc);
    expect(crearEstado(doc).getState().documento()).toEqual(doc);
  });

  it("lo creado desde un elemento puede quedar anclado en ambos extremos", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const presta = e.getState().agregar("relacion", { anclaId: socio, posicion: { x: 0, y: -150 }, anclas: { ancla: arriba, nuevo: abajo } });
    expect(e.getState().documento().aristas[0]).toMatchObject({ relacion: presta, entidad: socio, anclaRelacion: abajo, anclaEntidad: arriba });
  });

  it("reanclar cambia un extremo, lo deja flotante con null y se deshace en un paso", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    e.getState().agregar("atributo", { anclaId: socio });
    const id = e.getState().aristas[0]!.id;
    e.getState().reanclar(id, "origen", arriba);
    expect(e.getState().aristas[0]!.data).toMatchObject({ anclaOrigen: arriba });
    e.getState().reanclar(id, "origen", null);
    expect(e.getState().aristas[0]!.data?.anclaOrigen).toBeUndefined();
    e.getState().deshacer();
    expect(e.getState().aristas[0]!.data).toMatchObject({ anclaOrigen: arriba });
  });

  it("al reubicar con `flotantes` se quitan todas las anclas", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    e.getState().agregar("relacion", { anclaId: socio, anclas: { ancla: arriba, nuevo: abajo } });
    e.getState().reubicar(new Map([[socio, { x: 40, y: 40 }]]), { registrar: true, flotantes: true });
    const d = e.getState().aristas[0]!.data;
    expect(d?.anclaOrigen).toBeUndefined();
    expect(d?.anclaDestino).toBeUndefined();
    e.getState().deshacer();
    expect(e.getState().aristas[0]!.data).toMatchObject({ anclaOrigen: abajo, anclaDestino: arriba });
  });

  it("ninguna conexión nueva queda flotante: sin cruz elegida, se ancla en las enfrentadas", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    // Desde la paleta o un atajo, con la entidad seleccionada.
    e.getState().agregar("atributo", { anclaId: socio, posicion: { x: 0, y: -120 } });
    const presta = e.getState().agregar("relacion", { posicion: { x: 300, y: 0 } });
    // Arrastrando y soltando sobre el cuerpo, sin cruz.
    e.getState().conectar(presta, socio);
    const [pertenencia, participacion] = e.getState().documento().aristas;
    expect(pertenencia).toMatchObject({ anclaDuenio: { x: 0.5, y: 0 }, anclaAtributo: { x: 0.5, y: 1 } });
    expect(participacion).toMatchObject({ anclaRelacion: { x: 0, y: 0.5 }, anclaEntidad: { x: 1, y: 0.5 } });
  });

  it("después de ordenar, todas las conexiones vuelven a una cruz", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    e.getState().agregar("relacion", { anclaId: socio, posicion: { x: 300, y: 0 } });
    e.getState().reubicar(new Map([[socio, { x: 300, y: 300 }]]), { registrar: true, flotantes: true });
    e.getState().anclarTodas();
    expect(e.getState().documento().aristas[0]).toMatchObject({ anclaRelacion: { x: 0.5, y: 1 }, anclaEntidad: { x: 0.5, y: 0 } });
  });

  it("cambiar el tamaño lo guarda en el documento y se deshace en un paso", () => {
    const e = crearEstado();
    const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
    const pasos = e.getState().pasado.length;
    e.getState().aplicarCambiosNodos([{ id: socio, type: "dimensions", resizing: true, dimensions: { width: 150, height: 60 } }]);
    e.getState().aplicarCambiosNodos([{ id: socio, type: "dimensions", resizing: true, dimensions: { width: 180.4, height: 72 } }]);
    e.getState().aplicarCambiosNodos([{ id: socio, type: "dimensions", resizing: false, dimensions: { width: 180.4, height: 72 } }]);
    expect(e.getState().documento().nodos[0]).toMatchObject({ ancho: 180, alto: 72 });
    expect(e.getState().pasado.length).toBe(pasos + 1);
    e.getState().deshacer();
    expect(e.getState().documento().nodos[0]).not.toHaveProperty("ancho");
  });

  it("un documento guardado antes de las cruces se abre con sus conexiones ancladas, sin otros cambios", () => {
    const antiguo = Diagrama.parse({
      nodos: [
        { id: "e", tipo: "entidad", nombre: "Socio", x: 0, y: 0 },
        { id: "a", tipo: "atributo", nombre: "rut", x: 0, y: -90, clave: "clave" },
      ],
      aristas: [{ id: "c", tipo: "pertenencia", duenio: "e", atributo: "a" }],
    });
    const e = crearEstado(antiguo);
    expect(e.getState().documento()).toEqual({
      ...antiguo,
      aristas: [{ ...antiguo.aristas[0], anclaDuenio: { x: 0.5, y: 0 }, anclaAtributo: { x: 0.5, y: 1 } }],
    });
    // Abrirlo no es un paso de deshacer.
    expect(e.getState().pasado).toHaveLength(0);
  });

  it("las dos líneas de una relación recursiva antigua quedan en cruces distintas", () => {
    const antiguo = Diagrama.parse({
      nodos: [
        { id: "e", tipo: "entidad", nombre: "Persona", x: 0, y: 0 },
        { id: "r", tipo: "relacion", nombre: "Supervisa", x: 300, y: 0 },
      ],
      aristas: [
        { id: "c1", tipo: "participacion", relacion: "r", entidad: "e", cardinalidad: "1" },
        { id: "c2", tipo: "participacion", relacion: "r", entidad: "e", cardinalidad: "N" },
      ],
    });
    const [p1, p2] = crearEstado(antiguo).getState().documento().aristas as { anclaRelacion: Ancla; anclaEntidad: Ancla }[];
    expect(p1!.anclaRelacion).not.toEqual(p2!.anclaRelacion);
    expect(p1!.anclaEntidad).not.toEqual(p2!.anclaEntidad);
  });
});
