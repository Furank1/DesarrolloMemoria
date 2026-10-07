import { describe, expect, it } from "vitest";
import { alinear, ANCLAS, anclaMasCercana, extremos, puntoDeAncla, puntoEnBorde } from "../../src/diagramador/geometria";
import { crearNodo, decorarAristas, type AristaDER, type NodoDER } from "../../src/diagramador/modelo";
import { posicionEnDireccion } from "../../src/diagramador/ubicacion";

const caja = { x: 0, y: 0, ancho: 100, alto: 40 };

describe("HU-06 geometría de las aristas", () => {
  it("rectángulo: sale por el lado que corresponde", () => {
    expect(puntoEnBorde("entidad", caja, { x: 500, y: 0 })).toEqual({ x: 50, y: 0 });
    expect(puntoEnBorde("entidad", caja, { x: 0, y: -300 })).toEqual({ x: 0, y: -20 });
    const diagonal = puntoEnBorde("entidad", caja, { x: 100, y: 100 });
    expect(diagonal.y).toBeCloseTo(20);
    expect(diagonal.x).toBeCloseTo(20);
  });

  it("rombo: el punto cae sobre |x|/a + |y|/b = 1", () => {
    const p = puntoEnBorde("relacion", caja, { x: 80, y: 60 });
    expect(Math.abs(p.x) / 50 + Math.abs(p.y) / 20).toBeCloseTo(1);
  });

  it("elipse: el punto cae sobre x²/a² + y²/b² = 1", () => {
    const p = puntoEnBorde("atributo", caja, { x: -70, y: 45 });
    expect((p.x * p.x) / 2500 + (p.y * p.y) / 400).toBeCloseTo(1);
  });

  it("desplaza en paralelo las dos líneas de una relación recursiva", () => {
    const t = extremos({ forma: "relacion", caja: { ...caja } }, { forma: "entidad", caja: { ...caja, x: 300 } }, 10);
    expect(t.desde.x).toBeCloseTo(0);
    expect(t.desde.y).toBeCloseTo(10);
    expect(t.hasta.x).toBeCloseTo(300);
    expect(t.hasta.y).toBeCloseTo(10);
    expect(t.bordeHasta.x).toBeCloseTo(250);
  });
});

describe("anclas de las conexiones", () => {
  it("todas las anclas caen sobre el contorno de su forma", () => {
    for (const a of ANCLAS.relacion) expect(Math.abs(a.x - 0.5) / 0.5 + Math.abs(a.y - 0.5) / 0.5).toBeCloseTo(1);
    for (const a of ANCLAS.atributo) expect((a.x - 0.5) ** 2 / 0.25 + (a.y - 0.5) ** 2 / 0.25).toBeCloseTo(1);
    for (const a of ANCLAS.entidad) expect([a.x, a.y].some((v) => v === 0 || v === 1)).toBe(true);
  });

  it("convierte un ancla relativa en un punto del lienzo", () => {
    expect(puntoDeAncla(caja, { x: 1, y: 0.5 })).toEqual({ x: 50, y: 0 });
    expect(puntoDeAncla({ x: 100, y: 100, ancho: 80, alto: 40 }, { x: 0.25, y: 0 })).toEqual({ x: 80, y: 80 });
  });

  it("un extremo fijo sale de su ancla y el flotante apunta hacia él", () => {
    const t = extremos({ forma: "relacion", caja, ancla: { x: 0.5, y: 1 } }, { forma: "entidad", caja: { ...caja, x: 0, y: 200 } }, 11);
    expect(t.desde).toEqual({ x: 0, y: 20 });
    expect(t.bordeDesde).toEqual({ x: 0, y: 20 });
    // Flotante: toca el borde superior de la entidad, sin desplazamiento en paralelo.
    expect(t.bordeHasta.x).toBeCloseTo(0);
    expect(t.bordeHasta.y).toBeCloseTo(180);
  });

  it("con los dos extremos fijos, la línea va de ancla a ancla", () => {
    const t = extremos({ forma: "entidad", caja, ancla: { x: 1, y: 0.5 } }, { forma: "entidad", caja: { ...caja, x: 300 }, ancla: { x: 0, y: 0.25 } }, 0);
    expect(t.desde).toEqual({ x: 50, y: 0 });
    expect(t.hasta).toEqual({ x: 250, y: -10 });
  });

  it("encuentra el ancla más cercana a un punto", () => {
    expect(anclaMasCercana("entidad", caja, { x: 30, y: -25 })).toEqual({ x: 0.75, y: 0 });
    expect(anclaMasCercana("relacion", caja, { x: -60, y: 2 })).toEqual({ x: 0, y: 0.5 });
  });
});

describe("ubicación de lo creado desde una flecha", () => {
  const entidad = { ...crearNodo("entidad", "e1", "Socio", { x: 0, y: 0 }), measured: { width: 130, height: 48 } } as NodoDER;

  it("queda en la dirección de la flecha", () => {
    const p = posicionEnDireccion(entidad, "derecha", "relacion", [entidad]);
    expect(p.y).toBe(0);
    expect(p.x).toBeGreaterThan(130);
    const q = posicionEnDireccion(entidad, "arriba", "relacion", [entidad]);
    expect(q.x).toBe(0);
    expect(q.y).toBeLessThan(-58);
  });

  it("si el lugar está ocupado, se corre hacia un costado", () => {
    const libre = posicionEnDireccion(entidad, "derecha", "relacion", [entidad]);
    const ocupante = { ...crearNodo("relacion", "r1", "Pide", libre), measured: { width: 130, height: 68 } } as NodoDER;
    const p = posicionEnDireccion(entidad, "derecha", "relacion", [entidad, ocupante]);
    expect(p).not.toEqual(libre);
    expect(Math.abs(p.y - libre.y) >= 68 || p.x > libre.x).toBe(true);
  });
});

describe("guías de alineación al arrastrar", () => {
  const otra = { x: 200, y: 100, ancho: 120, alto: 50 };

  it("alinea los centros cuando quedan dentro del umbral", () => {
    const r = alinear({ x: 204, y: 300, ancho: 100, alto: 40 }, [otra], 6);
    expect(r.x).toBe(200);
    expect(r.guiaX).toBe(200);
    expect(r.y).toBe(300);
    expect(r.guiaY).toBeNull();
  });

  it("alinea bordes: el borde izquierdo con el borde izquierdo de la otra", () => {
    // Borde izquierdo de la otra: 140. La movida (ancho 50) con centro 168 tiene su borde izquierdo en 143.
    const r = alinear({ x: 168, y: 400, ancho: 50, alto: 40 }, [otra], 6);
    expect(r.x).toBe(165);
    expect(r.guiaX).toBe(140);
  });

  it("no ajusta nada fuera del umbral", () => {
    const r = alinear({ x: 230, y: 180, ancho: 20, alto: 20 }, [otra], 6);
    expect(r).toEqual({ x: 230, y: 180, guiaX: null, guiaY: null });
  });

  it("elige la coincidencia más cercana en cada eje", () => {
    const r = alinear({ x: 101, y: 98, ancho: 40, alto: 40 }, [{ x: 104, y: 500, ancho: 40, alto: 40 }, { x: 100, y: 600, ancho: 40, alto: 40 }, { x: 900, y: 100, ancho: 40, alto: 40 }], 6);
    expect(r.x).toBe(100);
    expect(r.y).toBe(100);
    expect(r.guiaY).toBe(100);
  });
});

const p = (id: string, source: string, target: string, cardinalidad: "1" | "N"): AristaDER => ({
  id,
  source,
  target,
  type: "chen",
  data: { tipo: "participacion", participacion: "parcial", cardinalidad },
});

describe("HU-06 cardinalidad en notación clásica", () => {
  it("1:N se lee 1 y N", () => {
    const [a, b] = decorarAristas([p("a", "r", "x", "1"), p("b", "r", "y", "N")]);
    expect(a?.data?.letra).toBe("1");
    expect(b?.data?.letra).toBe("N");
  });

  it("M:N se lee M y N, en el orden en que se conectaron", () => {
    const [a, b] = decorarAristas([p("a", "r", "x", "N"), p("b", "r", "y", "N")]);
    expect(a?.data?.letra).toBe("M");
    expect(b?.data?.letra).toBe("N");
  });

  it("separa las dos líneas de una relación recursiva, y solo esas", () => {
    const [a, b, c] = decorarAristas([p("a", "r", "x", "1"), p("b", "r", "x", "N"), p("c", "r", "y", "N")]);
    expect(a?.data?.desplazamiento).toBeLessThan(0);
    expect(b?.data?.desplazamiento).toBeGreaterThan(0);
    expect(c?.data?.desplazamiento).toBe(0);
  });
});
