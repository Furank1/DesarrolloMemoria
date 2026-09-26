import { Diagrama, validarConexion, type Arista, type ContenidoDiagrama, type Nodo } from "@der/shared";
import { describe, expect, it } from "vitest";

const ent = (id: string, nombre = id): Nodo => ({ id, tipo: "entidad", nombre, x: 0, y: 0, debil: false });
const rel = (id: string, nombre = id): Nodo => ({ id, tipo: "relacion", nombre, x: 0, y: 0, identificadora: false });
const atr = (id: string, extra: Partial<Extract<Nodo, { tipo: "atributo" }>> = {}): Nodo => ({
  id,
  tipo: "atributo",
  nombre: id,
  x: 0,
  y: 0,
  clave: "ninguna",
  multivaluado: false,
  derivado: false,
  compuesto: false,
  ...extra,
});
const part = (id: string, relacion: string, entidad: string): Arista => ({ id, tipo: "participacion", relacion, entidad, participacion: "parcial", cardinalidad: "N" });
const pert = (id: string, duenio: string, atributo: string): Arista => ({ id, tipo: "pertenencia", duenio, atributo });

function diagrama(nodos: Nodo[], aristas: Arista[] = []): ContenidoDiagrama {
  return { nodos, aristas };
}

describe("HU-06 reglas de conexión", () => {
  it("no conecta dos entidades ni dos relaciones", () => {
    const d = diagrama([ent("socio"), ent("libro"), rel("presta"), rel("reserva")]);
    const a = validarConexion(d, "socio", "libro");
    expect(a.ok).toBe(false);
    if (!a.ok) expect(a.motivo).toMatch(/agrega una relación/);
    expect(validarConexion(d, "presta", "reserva").ok).toBe(false);
  });

  it("no conecta un elemento consigo mismo", () => {
    expect(validarConexion(diagrama([ent("socio")]), "socio", "socio").ok).toBe(false);
  });

  it("normaliza la participación como relación → entidad, sin importar el sentido del arrastre", () => {
    const d = diagrama([ent("socio"), rel("presta")]);
    for (const [a, b] of [["socio", "presta"], ["presta", "socio"]] as const) {
      const r = validarConexion(d, a, b);
      expect(r).toEqual({ ok: true, arista: { tipo: "participacion", relacion: "presta", entidad: "socio", participacion: "parcial", cardinalidad: "N" } });
    }
  });

  it("permite una relación recursiva (dos veces la misma entidad), pero no una tercera", () => {
    const una = diagrama([ent("empleado"), rel("supervisa")], [part("p1", "supervisa", "empleado")]);
    expect(validarConexion(una, "supervisa", "empleado").ok).toBe(true);
    const dos = diagrama(una.nodos as Nodo[], [...una.aristas, part("p2", "supervisa", "empleado")]);
    const r = validarConexion(dos, "empleado", "supervisa");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/dos veces/);
  });

  it("permite relaciones ternarias", () => {
    const d = diagrama([ent("a"), ent("b"), ent("c"), rel("r")], [part("p1", "r", "a"), part("p2", "r", "b")]);
    expect(validarConexion(d, "c", "r").ok).toBe(true);
  });

  it("conecta atributos a entidades y a relaciones, normalizando dueño → atributo", () => {
    const d = diagrama([ent("socio"), rel("presta"), atr("rut"), atr("fecha")]);
    expect(validarConexion(d, "rut", "socio")).toEqual({ ok: true, arista: { tipo: "pertenencia", duenio: "socio", atributo: "rut" } });
    expect(validarConexion(d, "presta", "fecha")).toEqual({ ok: true, arista: { tipo: "pertenencia", duenio: "presta", atributo: "fecha" } });
  });

  it("un atributo pertenece a un solo elemento", () => {
    const d = diagrama([ent("socio"), ent("libro"), atr("rut")], [pert("x", "socio", "rut")]);
    const r = validarConexion(d, "rut", "libro");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/ya pertenece a «socio»/);
  });

  it("dos atributos solo se conectan si uno es compuesto", () => {
    const simples = diagrama([atr("calle"), atr("numero")]);
    const r = validarConexion(simples, "calle", "numero");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/compuesto/);

    const conCompuesto = diagrama([atr("direccion", { compuesto: true }), atr("calle")]);
    // Da igual desde cuál se arrastre: el compuesto queda como dueño.
    expect(validarConexion(conCompuesto, "calle", "direccion")).toEqual({ ok: true, arista: { tipo: "pertenencia", duenio: "direccion", atributo: "calle" } });
    expect(validarConexion(conCompuesto, "direccion", "calle")).toEqual({ ok: true, arista: { tipo: "pertenencia", duenio: "direccion", atributo: "calle" } });
  });

  it("no permite ciclos entre atributos compuestos", () => {
    // a es compuesto y dueño de b (también compuesto); b no puede ser dueño de a.
    const d = diagrama([atr("a", { compuesto: true }), atr("b", { compuesto: true })], [pert("x", "a", "b")]);
    expect(validarConexion(d, "b", "a").ok).toBe(false);
  });

  it("el esquema del documento acepta el valor por defecto de la base de datos", () => {
    expect(Diagrama.parse({ nodos: [], aristas: [] })).toEqual({ version: 1, nodos: [], aristas: [] });
  });
});
