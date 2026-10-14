import { describe, expect, it } from "vitest";
import { ATAJOS_FIGURAS, ATAJOS_FIGURAS_SIMPLES, atajoDe, varianteDeTecla } from "../../src/diagramador/atajos";
import { VARIANTES } from "../../src/diagramador/modelo";

describe("HU-06 atajos de teclado", () => {
  it("cada atajo crea una figura que existe", () => {
    for (const a of ATAJOS_FIGURAS) expect(VARIANTES[a.variante]).toBeDefined();
  });

  it("Mayús elige la variante débil o identificadora, y si no hay, la de la tecla sola", () => {
    expect(varianteDeTecla("e", false)).toBe("entidad");
    expect(varianteDeTecla("E", true)).toBe("entidad-debil");
    expect(varianteDeTecla("R", true)).toBe("relacion-identificadora");
    expect(varianteDeTecla("A", true)).toBe("atributo");
    expect(varianteDeTecla("x", false)).toBeUndefined();
  });

  it("la paleta y las listas de ayuda muestran las mismas teclas que el manejador", () => {
    expect(atajoDe("atributo-clave")).toBe("K");
    expect(atajoDe("atributo-derivado")).toBeUndefined();
    expect(ATAJOS_FIGURAS_SIMPLES.map((a) => a.tecla)).toEqual(["E", "R", "A", "K"]);
  });
});
