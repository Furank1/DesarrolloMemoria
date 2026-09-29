import { afterEach, describe, expect, it } from "vitest";
import { CLAVE_TEMA, useTema } from "../src/estado/tema";

describe("tema de la interfaz", () => {
  afterEach(() => useTema.getState().fijar("sistema"));

  it("fijar oscuro aplica el atributo y recuerda la preferencia", () => {
    useTema.getState().fijar("oscuro");
    expect(document.documentElement.dataset.tema).toBe("oscuro");
    expect(localStorage.getItem(CLAVE_TEMA)).toBe("oscuro");
    expect(useTema.getState().tema).toBe("oscuro");
  });

  it("volver a sistema olvida la preferencia y sigue al equipo (claro en jsdom)", () => {
    useTema.getState().fijar("oscuro");
    useTema.getState().fijar("sistema");
    expect(localStorage.getItem(CLAVE_TEMA)).toBeNull();
    expect(useTema.getState()).toMatchObject({ preferencia: "sistema", tema: "claro" });
    expect(document.documentElement.dataset.tema).toBe("claro");
  });
});
