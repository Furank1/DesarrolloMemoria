import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";
import { useAccesoIA } from "../src/ia/estado";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const docente = { id: 1, nombre: "Renzo Angles", correo: "r@u.cl", rol: "docente", estado: "activa" };
const ejercicio = {
  id: 2,
  titulo: "Clínica veterinaria",
  minimundo: "",
  dificultad: null,
  referencia: { version: 1, nodos: [], aristas: [] },
  estado: "borrador",
  actualizadoEn: "2026-09-28 11:00:00",
};
const LISTO = { estado: "listo", proveedor: "gemini", modelo: "gemini-flash", sufijo: "x9Qa", imagenes: true, verificadoEn: "2026-10-08 12:00:00", actualizadoEn: "2026-10-08 12:00:00" };
const IMPORTADO = {
  diagrama: {
    version: 1,
    nodos: [
      { id: "e-mascota", tipo: "entidad", nombre: "Mascota", x: 200, y: 200, debil: false },
      { id: "a-mascota-chip", tipo: "atributo", nombre: "Chip", x: 200, y: 80, clave: "clave", multivaluado: false, derivado: false, compuesto: false },
    ],
    aristas: [{ id: "p-a-mascota-chip", tipo: "pertenencia", duenio: "e-mascota", atributo: "a-mascota-chip" }],
  },
  modelo: "gemini-flash-001",
  entidades: 1,
  relaciones: 0,
  atributos: 1,
  omitidos: 2,
};

let acceso: Record<string, unknown>;
let importacion: () => Promise<Response>;
let peticiones: { metodo: string; url: string; cuerpo: unknown }[];

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null });
  acceso = LISTO;
  importacion = () => respuesta(200, { importacion: IMPORTADO });
  peticiones = [];
  // jsdom no crea vistas previas de archivos.
  URL.createObjectURL = vi.fn(() => "blob:vista");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    peticiones.push({ metodo, url, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: docente });
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso });
    if (url.endsWith("/ejercicios/2") && metodo === "GET") return respuesta(200, { ejercicio });
    if (url.endsWith("/ejercicios/2") && metodo === "PUT") return respuesta(200, { ejercicio });
    if (url.endsWith("/importacion/2")) return importacion();
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar() {
  return render(
    <MemoryRouter initialEntries={["/docente/ejercicios/2"]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(200).fill(7)])], "der.png", { type: "image/png" });

async function abrirDialogo() {
  montar();
  fireEvent.click(await screen.findByRole("button", { name: "Importar desde imagen" }));
  return screen.findByRole("dialog");
}

async function convertir(archivo = png()) {
  const dialogo = await abrirDialogo();
  fireEvent.change(dialogo.querySelector("input[type=file]")!, { target: { files: [archivo] } });
  await within(dialogo).findByAltText("Vista previa de la imagen elegida");
  fireEvent.click(within(dialogo).getByRole("button", { name: "Convertir" }));
  return dialogo;
}

const puts = () => peticiones.filter((p) => p.metodo === "PUT");

describe("HU-23 importar desde una imagen (cliente)", () => {
  it("abre el diagrama importado como borrador que no se guarda hasta confirmarlo", async () => {
    await convertir();
    const aviso = await screen.findByRole("region", { name: "Diagrama importado" });
    expect(aviso).toHaveTextContent("1 entidad, 0 relaciones y 1 atributo; 2 elementos no se pudieron incorporar");
    expect(aviso).toHaveTextContent(/puede contener errores/);
    const pedida = peticiones.find((p) => p.url.endsWith("/importacion/2"))!;
    expect(pedida.cuerpo).toMatchObject({ tipo: "image/png" });
    expect((pedida.cuerpo as { datos: string }).datos).toMatch(/^iVBORw0KGgo/);
    // Mientras no se confirme, no se publica ni se guarda.
    expect(screen.getByRole("button", { name: "Publicar" })).toBeDisabled();
    await new Promise((r) => setTimeout(r, 1800));
    expect(puts()).toHaveLength(0);

    fireEvent.click(within(aviso).getByRole("button", { name: "Usar como referencia" }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect((puts()[0]!.cuerpo as { referencia: { nodos: { nombre: string }[] } }).referencia.nodos.map((n) => n.nombre)).toEqual(["Mascota", "Chip"]);
    expect(screen.queryByRole("region", { name: "Diagrama importado" })).toBeNull();
  }, 15_000);

  it("descartar el borrador vuelve a la referencia guardada sin guardar nada", async () => {
    await convertir();
    fireEvent.click(within(await screen.findByRole("region", { name: "Diagrama importado" })).getByRole("button", { name: "Descartar" }));
    expect(screen.queryByRole("region", { name: "Diagrama importado" })).toBeNull();
    expect(screen.queryByText("Mascota")).toBeNull();
    expect(puts()).toHaveLength(0);
  }, 15_000);

  it("sin acceso a IA, explica cómo habilitar la importación", async () => {
    acceso = { ...LISTO, estado: "sin-configurar", proveedor: null, modelo: null };
    const dialogo = await abrirDialogo();
    expect(await within(dialogo).findByRole("link", { name: "Configurar acceso a IA" })).toHaveAttribute("href", "/acceso-ia");
    expect(within(dialogo).queryByRole("button", { name: "Convertir" })).toBeNull();
  }, 15_000);
});

describe("HU-24 errores de la importación (cliente)", () => {
  it("advierte antes de convertir si el modelo no admite imágenes", async () => {
    acceso = { ...LISTO, imagenes: false };
    const dialogo = await abrirDialogo();
    expect(await within(dialogo).findByText("Tu modelo no admite imágenes")).toBeInTheDocument();
    expect(within(dialogo).getByRole("link", { name: "Elegir otro modelo" })).toBeInTheDocument();
  }, 15_000);

  it("valida el formato antes de enviar la imagen", async () => {
    const dialogo = await abrirDialogo();
    fireEvent.change(dialogo.querySelector("input[type=file]")!, { target: { files: [new File(["GIF89a"], "der.gif", { type: "image/gif" })] } });
    expect(await within(dialogo).findByText(/formato de la imagen no se admite/)).toBeInTheDocument();
    expect(within(dialogo).getByRole("button", { name: "Convertir" })).toBeDisabled();
    expect(peticiones.some((p) => p.url.endsWith("/importacion/2"))).toBe(false);
  }, 15_000);

  it("si la imagen no es un DER, lo dice y deja el diagrama como estaba", async () => {
    importacion = () => respuesta(422, { error: "No se reconoció un diagrama entidad-relación en la imagen.", codigo: "imagen-no-reconocible" });
    const dialogo = await convertir();
    expect(await within(dialogo).findByText(/No se reconoció un diagrama/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Diagrama importado" })).toBeNull();
    expect(puts()).toHaveLength(0);
  }, 15_000);

  it("ante un fallo del proveedor ofrece reintentar", async () => {
    importacion = () => respuesta(504, { error: "El proveedor tardó demasiado en responder y se canceló la espera.", codigo: "tiempo-agotado" });
    const dialogo = await convertir();
    expect(await within(dialogo).findByText(/tardó demasiado/)).toBeInTheDocument();
    importacion = () => respuesta(200, { importacion: IMPORTADO });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("region", { name: "Diagrama importado" })).toBeInTheDocument();
  }, 15_000);
});
