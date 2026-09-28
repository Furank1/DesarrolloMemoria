import { describe, expect, it } from "vitest";
import { confirmacionEliminar } from "../../src/diagramador/eliminacion";
import { crearEstado, LIMITE_HISTORIAL } from "../../src/diagramador/estado";

const nombres = (e: ReturnType<typeof crearEstado>) => e.getState().nodos.map((n) => n.data.nombre);

/** Entidad Socio con un atributo clave y una relación conectada. */
function socioConRelacion() {
  const e = crearEstado();
  const socio = e.getState().agregar("entidad", { posicion: { x: 0, y: 0 } });
  const rut = e.getState().agregar("atributo-clave", { anclaId: socio });
  const presta = e.getState().agregar("relacion", { anclaId: socio });
  return { e, socio, rut, presta };
}

describe("HU-07 deshacer y rehacer", () => {
  it("deshace y rehace agregar elementos, uno por paso", () => {
    const e = crearEstado();
    e.getState().agregar("entidad");
    e.getState().agregar("entidad");
    expect(nombres(e)).toEqual(["Entidad", "Entidad 2"]);
    e.getState().deshacer();
    expect(nombres(e)).toEqual(["Entidad"]);
    e.getState().deshacer();
    expect(nombres(e)).toEqual([]);
    e.getState().rehacer();
    e.getState().rehacer();
    expect(nombres(e)).toEqual(["Entidad", "Entidad 2"]);
  });

  it("crear y nombrar un elemento se deshace de una vez", () => {
    const e = crearEstado();
    const id = e.getState().agregar("entidad");
    for (const parcial of ["S", "So", "Soc", "Socio"]) e.getState().renombrar(id, parcial);
    expect(e.getState().pasado).toHaveLength(1);
    e.getState().deshacer();
    expect(e.getState().nodos).toHaveLength(0);
  });

  it("renombrar después, letra por letra, es un solo paso que vuelve al nombre anterior", () => {
    const e = crearEstado();
    const id = e.getState().agregar("entidad");
    e.getState().conectar(id, id); // una acción distinta en medio (rechazada: no registra)
    e.getState().actualizarNodo(id, { debil: true });
    for (const parcial of ["A", "Al", "Alumno"]) e.getState().renombrar(id, parcial);
    e.getState().deshacer();
    expect(nombres(e)).toEqual(["Entidad"]);
    expect(e.getState().nodos[0]!.data).toMatchObject({ debil: true });
  });

  it("una acción nueva descarta lo que se podía rehacer", () => {
    const e = crearEstado();
    e.getState().agregar("entidad");
    e.getState().deshacer();
    expect(e.getState().futuro).toHaveLength(1);
    e.getState().agregar("relacion");
    expect(e.getState().futuro).toHaveLength(0);
  });

  it("eliminar un nodo y sus conexiones es un solo paso", async () => {
    const { e, socio, presta } = socioConRelacion();
    const antes = e.getState().pasado.length;
    e.getState().aplicarCambiosNodos([{ type: "remove", id: socio }]);
    e.getState().aplicarCambiosAristas(e.getState().aristas.map((a) => ({ type: "remove" as const, id: a.id })));
    expect(e.getState().pasado.length).toBe(antes + 1);
    await Promise.resolve();
    e.getState().deshacer();
    expect(e.getState().nodos.map((n) => n.id)).toContain(socio);
    expect(e.getState().aristas.some((a) => a.source === presta && a.target === socio)).toBe(true);
  });

  it("mover un elemento se registra al soltarlo, y un clic sin desplazamiento no", () => {
    const { e, socio } = socioConRelacion();
    const antes = e.getState().pasado.length;
    e.getState().aplicarCambiosNodos([{ type: "position", id: socio, position: { x: 0, y: 0 }, dragging: true }]);
    e.getState().aplicarCambiosNodos([{ type: "position", id: socio, position: { x: 0, y: 0 }, dragging: false }]);
    expect(e.getState().pasado.length).toBe(antes);
    e.getState().aplicarCambiosNodos([{ type: "position", id: socio, position: { x: 40, y: 0 }, dragging: true }]);
    e.getState().aplicarCambiosNodos([{ type: "position", id: socio, position: { x: 80, y: 20 }, dragging: true }]);
    e.getState().aplicarCambiosNodos([{ type: "position", id: socio, position: { x: 80, y: 20 }, dragging: false }]);
    expect(e.getState().pasado.length).toBe(antes + 1);
    e.getState().deshacer();
    expect(e.getState().nodos.find((n) => n.id === socio)!.position).toEqual({ x: 0, y: 0 });
  });

  it("la selección no es parte del historial", () => {
    const { e, socio } = socioConRelacion();
    const antes = e.getState().pasado.length;
    e.getState().seleccionar([socio]);
    expect(e.getState().pasado.length).toBe(antes);
    e.getState().deshacer();
    expect(e.getState().nodos.every((n) => !n.selected)).toBe(true);
  });

  it("limita la cantidad de pasos guardados", () => {
    const e = crearEstado();
    for (let i = 0; i < LIMITE_HISTORIAL + 20; i++) e.getState().agregar("atributo");
    expect(e.getState().pasado).toHaveLength(LIMITE_HISTORIAL);
  });
});

describe("HU-07 confirmación al eliminar", () => {
  it("no pide confirmación para un atributo suelto, una conexión o una entidad sin conexiones", () => {
    const { e, rut } = socioConRelacion();
    const s = e.getState();
    const atributo = s.nodos.find((n) => n.id === rut)!;
    const suArista = s.aristas.filter((a) => a.target === rut);
    expect(confirmacionEliminar([atributo], suArista)).toBeNull();
    expect(confirmacionEliminar([], [s.aristas[0]!])).toBeNull();
    const sola = crearEstado();
    sola.getState().agregar("entidad");
    expect(confirmacionEliminar(sola.getState().nodos, [])).toBeNull();
  });

  it("pide confirmación para una entidad conectada y avisa los atributos que quedan sueltos", () => {
    const { e, socio } = socioConRelacion();
    const s = e.getState();
    const mensaje = confirmacionEliminar(
      s.nodos.filter((n) => n.id === socio),
      s.aristas.filter((a) => a.source === socio || a.target === socio),
    );
    expect(mensaje).toBe("Se eliminará «Entidad» junto con 2 conexiones. 1 atributo quedará suelto.");
  });

  it("pide confirmación para varios elementos o varias conexiones", () => {
    const { e } = socioConRelacion();
    const s = e.getState();
    expect(confirmacionEliminar(s.nodos, s.aristas)).toMatch(/^Se eliminarán 3 elementos junto con 2 conexiones\.$/);
    expect(confirmacionEliminar([], s.aristas)).toBe("Se eliminarán 2 conexiones.");
  });
});
