import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { leerClaveMaestra } from "../src/config.js";
import { ErrorDescifrado, cifrar, contextoClave, descifrar } from "../src/ia/cifrado.js";

const clave = "sk-or-v1-0123456789abcdef0123456789abcdef";
const contexto = contextoClave(7, "openrouter");

describe("HU-18 cifrado de la clave de IA", () => {
  it("cifra y descifra la clave sin cambiarla", () => {
    const guardada = cifrar(clave, contexto);
    expect(guardada).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(guardada).not.toContain(clave);
    expect(descifrar(guardada, contexto)).toBe(clave);
  });

  it("usa un IV distinto en cada cifrado", () => {
    expect(cifrar(clave, contexto)).not.toBe(cifrar(clave, contexto));
  });

  it("falla si el texto cifrado fue alterado", () => {
    const [v, iv, etiqueta, datos] = cifrar(clave, contexto).split(".");
    const alterado = Buffer.from(datos!, "base64url");
    alterado[0] = alterado[0]! ^ 1;
    expect(() => descifrar([v, iv, etiqueta, alterado.toString("base64url")].join("."), contexto)).toThrow(ErrorDescifrado);
  });

  it("falla con una etiqueta truncada", () => {
    const [v, iv, etiqueta, datos] = cifrar(clave, contexto).split(".");
    const corta = Buffer.from(etiqueta!, "base64url").subarray(0, 8).toString("base64url");
    expect(() => descifrar([v, iv, corta, datos].join("."), contexto)).toThrow(ErrorDescifrado);
  });

  it("queda atada a su dueño y a su proveedor", () => {
    const guardada = cifrar(clave, contexto);
    expect(() => descifrar(guardada, contextoClave(8, "openrouter"))).toThrow(ErrorDescifrado);
    expect(() => descifrar(guardada, contextoClave(7, "openai"))).toThrow(ErrorDescifrado);
  });

  it("falla con otra clave maestra o un formato desconocido", () => {
    const guardada = cifrar(clave, contexto);
    expect(() => descifrar(guardada, contexto, crypto.randomBytes(32))).toThrow(ErrorDescifrado);
    expect(() => descifrar("v2.a.b.c", contexto)).toThrow(ErrorDescifrado);
    expect(() => descifrar("texto plano", contexto)).toThrow(ErrorDescifrado);
  });

  it("solo acepta una clave maestra de 32 bytes en base64", () => {
    const valida = crypto.randomBytes(32).toString("base64");
    expect(leerClaveMaestra(valida)).toHaveLength(32);
    expect(() => leerClaveMaestra(crypto.randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
    expect(() => leerClaveMaestra("no es base64 ni de lejos!!!!!!!!!!!!!!!!!!!")).toThrow(/32 bytes/);
    expect(() => leerClaveMaestra("")).toThrow(/32 bytes/);
  });
});
