import { AspectoObservacionIA, TipoObservacionIA } from "@der/shared";
import { describe, expect, it } from "vitest";
import { ESQUEMA_RESPUESTA } from "../src/retroalimentacion/prompt.js";

/*
 * El esquema que se envía al modelo repite los tipos y aspectos de
 * `shared`. No se derivan de allí para que el texto del prompt (y su versión)
 * no cambie al reordenar el código: esta prueba avisa si dejan de coincidir.
 */
describe("HU-19 esquema de la respuesta", () => {
  const items = (ESQUEMA_RESPUESTA as { properties: { observaciones: { items: { properties: Record<string, { enum?: string[] }> } } } }).properties
    .observaciones.items.properties;

  it("pide los mismos tipos de observación que interpreta el servidor", () => {
    expect(items.tipo?.enum).toEqual(TipoObservacionIA.options);
  });

  it("pide los mismos aspectos que interpreta el servidor", () => {
    expect(items.aspecto?.enum).toEqual(AspectoObservacionIA.options);
  });
});
