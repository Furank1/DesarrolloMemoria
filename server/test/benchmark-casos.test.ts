import { Dificultad, huellaSemantica, normalizarNombre, validarDiagrama } from "@der/shared";
import { describe, expect, it } from "vitest";
import { CASOS } from "../src/benchmark/casos.js";
import { construirDiagrama } from "../src/db/diagramaCompacto.js";
import { armarPrompt } from "../src/retroalimentacion/prompt.js";

describe("HU-19 casos del benchmark", () => {
  it("son tres por nivel, con ids únicos", () => {
    expect(new Set(CASOS.map((c) => c.id)).size).toBe(CASOS.length);
    for (const nivel of Dificultad.options) expect(CASOS.filter((c) => c.nivel === nivel)).toHaveLength(3);
  });

  it("hay un caso de control, con la solución correcta, por nivel", () => {
    for (const nivel of Dificultad.options) expect(CASOS.filter((c) => c.nivel === nivel && c.errores.length === 0)).toHaveLength(1);
  });

  describe.each(CASOS)("$id $titulo", (caso) => {
    const referencia = construirDiagrama(caso.referencia);
    const solucion = construirDiagrama(caso.solucion);
    const nombres = new Set(solucion.nodos.map((n) => normalizarNombre(n.nombre)));

    it("la referencia y la solución pasan la validación de notación", () => {
      // Con observaciones de notación el servidor no consulta al modelo (notacion-pendiente).
      expect(validarDiagrama(referencia)).toEqual([]);
      expect(validarDiagrama(solucion)).toEqual([]);
    });

    it("la solución no tiene entidades sin relación", () => {
      // La validación de notación las acepta, pero no son un error que interese medir.
      const conectadas = new Set(solucion.aristas.flatMap((a) => (a.tipo === "participacion" ? [a.entidad] : [])));
      expect(solucion.nodos.filter((n) => n.tipo === "entidad" && !conectadas.has(n.id)).map((n) => n.nombre)).toEqual([]);
    });

    it("la solución es distinta de la referencia", () => {
      expect(huellaSemantica(solucion)).not.toBe(huellaSemantica(referencia));
    });

    it("tiene un error de cada peso, o ninguno si es de control", () => {
      if (caso.errores.length) expect(caso.errores.map((e) => e.peso)).toEqual(["estructura", "representacion", "detalle"]);
    });

    it("cada error y la trampa se apoyan en una frase textual del minimundo", () => {
      for (const { cita } of [...caso.errores, caso.trampa]) expect(caso.minimundo).toContain(cita);
    });

    it("los elementos citados existen en la solución", () => {
      for (const { elementos } of [...caso.errores, caso.trampa]) {
        for (const e of elementos) expect(nombres, e).toContain(normalizarNombre(e));
      }
    });

    it("se arma el prompt sin errores", () => {
      const { solicitud } = armarPrompt(caso.minimundo, referencia, solucion);
      expect(solicitud.mensaje).toContain(caso.minimundo);
    });
  });
});
