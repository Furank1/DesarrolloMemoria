import { Diagrama } from "@der/shared";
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
