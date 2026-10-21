import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * Contraste de los tokens de color (WCAG 2.2): 4,5:1 para texto y 3:1 para
 * los trazos que dan significado (las figuras de Chen). Se lee estilos.css tal
 * cual, para ambos temas, así un cambio de paleta que rompa la legibilidad
 * se detecta aquí y no en pantalla.
 */

const css = readFileSync(resolve(__dirname, "../src/estilos.css"), "utf-8");

function tokens(bloque: string): Record<string, string> {
  const t: Record<string, string> = {};
  for (const m of bloque.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)) t[m[1]!] = m[2]!;
  return t;
}

const bloqueDe = (inicio: string) => {
  const i = css.indexOf(inicio);
  return css.slice(i, css.indexOf("}", i));
};
const claro = tokens(bloqueDe("@theme {"));
const oscuro = { ...claro, ...tokens(bloqueDe('[data-tema="oscuro"] {')) };

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
}

/** [primer plano, fondo] que deben leerse como texto. */
const TEXTO: [string, string][] = [
  ["tinta", "fondo"],
  ["tinta", "superficie"],
  ["tinta", "superficie-2"],
  ["tinta-2", "fondo"],
  ["tinta-2", "superficie"],
  ["tinta-2", "superficie-2"],
  ["tinta-3", "fondo"],
  ["tinta-3", "superficie"],
  ["acento", "fondo"],
  ["acento", "superficie"],
  ["acento", "acento-suave"],
  ["marfil", "pizarra"],
  ["sobre-intenso", "error"],
  ["ok", "ok-suave"],
  ["aviso", "aviso-suave"],
  ["error", "error-suave"],
  ["ok", "superficie"],
  ["error", "superficie"],
  // El destacador va bajo texto en tinta: la vista activa y lo que está en curso.
  ["tinta", "destacador"],
];

/** Trazos con significado: el contorno de cada figura sobre su relleno y sobre el lienzo. */
const TRAZOS: [string, string][] = [
  ["entidad", "entidad-fondo"],
  ["relacion", "relacion-fondo"],
  ["atributo", "atributo-fondo"],
  ["entidad", "lienzo"],
  ["relacion", "lienzo"],
  ["atributo", "lienzo"],
  ["tinta-2", "lienzo"],
];

describe.each([
  ["claro", claro],
  ["oscuro", oscuro],
])("contraste del tema %s", (_nombre, paleta) => {
  it.each(TEXTO)("texto %s sobre %s llega a 4,5:1", (frente, fondo) => {
    expect(paleta[frente], frente).toBeDefined();
    expect(paleta[fondo], fondo).toBeDefined();
    expect(contraste(paleta[frente]!, paleta[fondo]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(TRAZOS)("trazo %s sobre %s llega a 3:1", (frente, fondo) => {
    expect(contraste(paleta[frente]!, paleta[fondo]!)).toBeGreaterThanOrEqual(3);
  });
});
