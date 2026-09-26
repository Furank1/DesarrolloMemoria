import { describe, expect, it } from "vitest";
import { puntoEnBorde, tramo } from "../../src/diagramador/geometria";
import { decorarAristas, type AristaDER } from "../../src/diagramador/modelo";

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
    const { desde, hasta } = tramo({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
    expect(desde.x).toBeCloseTo(0);
    expect(desde.y).toBeCloseTo(10);
    expect(hasta.x).toBeCloseTo(100);
    expect(hasta.y).toBeCloseTo(10);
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
