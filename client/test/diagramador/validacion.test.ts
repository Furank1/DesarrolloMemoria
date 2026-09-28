import { normalizarNombre, problemasDeCoherencia, validarDiagrama, type Arista, type Nodo } from "@der/shared";
import { describe, expect, it } from "vitest";

const entidad = (id: string, nombre: string, debil = false): Nodo => ({ id, tipo: "entidad", nombre, x: 0, y: 0, debil });
const relacion = (id: string, nombre: string): Nodo => ({ id, tipo: "relacion", nombre, x: 0, y: 0, identificadora: false });
const atributo = (id: string, nombre: string, clave: "ninguna" | "clave" | "parcial" = "ninguna", compuesto = false): Nodo => ({
  id,
  tipo: "atributo",
  nombre,
  x: 0,
  y: 0,
  clave,
  multivaluado: false,
  derivado: false,
  compuesto,
});
const de = (duenio: string, atributoId: string): Arista => ({ id: `p-${duenio}-${atributoId}`, tipo: "pertenencia", duenio, atributo: atributoId });
const participa = (relacionId: string, entidadId: string, n = 1): Arista => ({
  id: `r-${relacionId}-${entidadId}-${n}`,
  tipo: "participacion",
  relacion: relacionId,
  entidad: entidadId,
  participacion: "parcial",
  cardinalidad: "N",
});

const codigos = (nodos: Nodo[], aristas: Arista[] = []) => validarDiagrama({ nodos, aristas }).map((o) => o.codigo);

describe("HU-08 validación de notación", () => {
  it("un diagrama bien formado no tiene observaciones", () => {
    const nodos = [entidad("s", "Socio"), atributo("rut", "rut", "clave"), entidad("l", "Libro"), atributo("isbn", "isbn", "clave"), relacion("p", "Presta")];
    const aristas = [de("s", "rut"), de("l", "isbn"), participa("p", "s"), participa("p", "l")];
    expect(validarDiagrama({ nodos, aristas })).toEqual([]);
  });

  it("señala la entidad sin atributo clave", () => {
    const obs = validarDiagrama({ nodos: [entidad("s", "Socio"), atributo("n", "nombre")], aristas: [de("s", "n")] });
    expect(obs).toEqual([expect.objectContaining({ codigo: "sin-clave", elementos: ["s"] })]);
    expect(obs[0]!.mensaje).toContain("Socio");
  });

  it("en una entidad débil acepta la clave parcial", () => {
    expect(codigos([entidad("e", "Evaluación", true), atributo("n", "número", "parcial")], [de("e", "n")])).toEqual([]);
    // Una clave parcial no basta en una entidad fuerte.
    expect(codigos([entidad("e", "Curso"), atributo("n", "número", "parcial")], [de("e", "n")])).toEqual(["sin-clave"]);
  });

  it("señala relaciones con menos de dos participaciones, pero acepta la recursiva", () => {
    const base = [entidad("p", "Persona"), atributo("rut", "rut", "clave")];
    expect(codigos([...base, relacion("r", "Supervisa")], [de("p", "rut")])).toEqual(["relacion-incompleta"]);
    expect(codigos([...base, relacion("r", "Supervisa")], [de("p", "rut"), participa("r", "p")])).toEqual(["relacion-incompleta"]);
    expect(codigos([...base, relacion("r", "Supervisa")], [de("p", "rut"), participa("r", "p", 1), participa("r", "p", 2)])).toEqual([]);
  });

  it("señala el atributo suelto", () => {
    expect(validarDiagrama({ nodos: [atributo("a", "fecha")], aristas: [] })).toEqual([expect.objectContaining({ codigo: "atributo-suelto", elementos: ["a"] })]);
  });

  it("señala los elementos sin nombre", () => {
    const obs = validarDiagrama({ nodos: [relacion("r", "   ")], aristas: [] });
    expect(obs.map((o) => o.codigo)).toContain("sin-nombre");
  });

  it("señala entidades con el mismo nombre, sin distinguir mayúsculas, tildes ni espacios", () => {
    const nodos = [entidad("a", "Alumno"), atributo("k1", "rut", "clave"), entidad("b", "  alumno "), atributo("k2", "rut", "clave"), entidad("c", "Álumno")];
    const obs = validarDiagrama({ nodos: [...nodos, atributo("k3", "id", "clave")], aristas: [de("a", "k1"), de("b", "k2"), de("c", "k3")] });
    expect(obs).toEqual([expect.objectContaining({ codigo: "nombre-repetido", elementos: ["a", "b", "c"] })]);
  });

  it("no confunde una entidad con una relación del mismo nombre, ni atributos iguales de dueños distintos", () => {
    const nodos = [entidad("s", "Socio"), atributo("r1", "rut", "clave"), entidad("l", "Libro"), atributo("r2", "Rut", "clave"), relacion("p", "Socio")];
    const aristas = [de("s", "r1"), de("l", "r2"), participa("p", "s"), participa("p", "l")];
    expect(validarDiagrama({ nodos, aristas })).toEqual([]);
  });

  it("señala atributos repetidos dentro de un mismo elemento, también en un compuesto", () => {
    const nodos = [entidad("s", "Socio"), atributo("r", "rut", "clave"), atributo("n1", "Nombre"), atributo("n2", "nombre"), atributo("c", "dirección", "ninguna", true), atributo("c1", "calle"), atributo("c2", "Calle")];
    const aristas = [de("s", "r"), de("s", "n1"), de("s", "n2"), de("s", "c"), de("c", "c1"), de("c", "c2")];
    const obs = validarDiagrama({ nodos, aristas }).filter((o) => o.codigo === "atributo-repetido");
    expect(obs.map((o) => o.elementos)).toEqual([["n1", "n2"], ["c1", "c2"]]);
  });

  it("normaliza nombres", () => {
    expect(normalizarNombre("  Información   del  Préstamo ")).toBe("informacion del prestamo");
  });
});

describe("HU-09 coherencia del documento guardado", () => {
  it("acepta un documento íntegro y señala ids repetidos y conexiones inválidas", () => {
    const nodos = [entidad("s", "Socio"), atributo("rut", "rut", "clave"), relacion("p", "Presta")];
    expect(problemasDeCoherencia({ nodos, aristas: [de("s", "rut"), participa("p", "s")] })).toEqual([]);
    expect(problemasDeCoherencia({ nodos: [...nodos, entidad("s", "Otra")], aristas: [] })).toHaveLength(1);
    expect(problemasDeCoherencia({ nodos, aristas: [participa("s", "p")] })).toHaveLength(1);
    expect(problemasDeCoherencia({ nodos, aristas: [de("p", "s")] })).toHaveLength(1);
    expect(problemasDeCoherencia({ nodos, aristas: [de("s", "rut"), { ...de("p", "rut"), id: "otra" }] })).toHaveLength(1);
  });
});
