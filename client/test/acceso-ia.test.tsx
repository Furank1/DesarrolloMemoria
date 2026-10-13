import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";
import { useAccesoIA } from "../src/ia/estado";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const estudiante = { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", rol: "estudiante", estado: "activa" };
const SIN = { estado: "sin-configurar", proveedor: null, modelo: null, sufijo: null, verificadoEn: null, actualizadoEn: null };
const LISTO = { estado: "listo", proveedor: "openrouter", modelo: "meta/llama:free", sufijo: "wxyz", verificadoEn: "2026-10-08 12:00:00", actualizadoEn: "2026-10-08 12:00:00" };
const MODELOS = [
  { id: "google/gemini", nombre: "Gemini", gratuito: false, imagenes: true, sugerido: false },
  { id: "meta/llama:free", nombre: "Llama gratis", gratuito: true, imagenes: false, sugerido: false },
];
const CLAVE = "sk-or-v1-claveDePruebaDelCliente0123wxyz";

let acceso: typeof SIN | typeof LISTO;
let peticiones: { metodo: string; url: string; cuerpo?: Record<string, unknown> }[];
let responderProbar: () => Promise<Response>;

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null, cargando: false });
  acceso = SIN;
  peticiones = [];
  responderProbar = () => respuesta(200, { latenciaMs: 850, acceso: LISTO });
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    const cuerpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    peticiones.push({ metodo, url, cuerpo });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/acceso-ia/modelos")) return respuesta(200, { modelos: MODELOS });
    if (url.endsWith("/acceso-ia/probar")) return responderProbar();
    if (url.endsWith("/acceso-ia") && metodo === "PUT") {
      acceso = LISTO;
      return respuesta(200, { acceso: LISTO });
    }
    if (url.endsWith("/acceso-ia") && metodo === "DELETE") {
      acceso = SIN;
      return respuesta(204);
    }
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar() {
  return render(
    <MemoryRouter initialEntries={["/acceso-ia"]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HU-18 vista Acceso a IA", () => {
  // La vista se carga de forma diferida: compilarla la primera vez se hace aquí, con su propio plazo,
  // y no dentro del primer caso, donde con toda la suite en paralelo podía superar los 5 s.
  beforeAll(() => import("../src/vistas/comunes/AccesoIA"), 30_000);

  it("configura proveedor, clave y modelo, y la clave no queda en la página", async () => {
    montar();
    await screen.findByRole("heading", { name: "¿Qué proveedor usarás?" });
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /OpenRouter/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const campo = await screen.findByLabelText("Clave de acceso (API key)");
    expect(campo).toHaveAttribute("type", "password");
    expect(campo).toHaveAttribute("autocomplete", "off");
    expect(campo.closest("form")).toBeNull();
    expect(screen.getByRole("link", { name: /Obtener una clave/ })).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.change(campo, { target: { value: CLAVE } });
    fireEvent.click(screen.getByRole("button", { name: "Comprobar clave" }));

    await screen.findByRole("heading", { name: "Elige el modelo" });
    expect(peticiones.find((p) => p.url.endsWith("/acceso-ia/modelos"))?.cuerpo).toEqual({ proveedor: "openrouter", clave: CLAVE });
    fireEvent.click(screen.getByRole("button", { name: "Gratuitos" }));
    expect(screen.queryByRole("option", { name: /Gemini/ })).toBeNull();
    fireEvent.click(screen.getByRole("option", { name: /Llama gratis/ }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar acceso" }));

    expect(await screen.findByRole("button", { name: "Probar conexión" })).toBeInTheDocument();
    expect(peticiones.find((p) => p.metodo === "PUT")?.cuerpo).toEqual({ proveedor: "openrouter", clave: CLAVE, modelo: "meta/llama:free" });
    expect(screen.getByText("•••• wxyz")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(CLAVE);
  });

  it("advierte una clave de otro proveedor sin enviarla", async () => {
    montar();
    fireEvent.click(await screen.findByRole("radio", { name: /Google Gemini/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.change(await screen.findByLabelText("Clave de acceso (API key)"), { target: { value: "sk-ant-api03-unaClaveDeAnthropicDePrueba" } });
    expect(screen.getByText(/parece ser de Anthropic/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Comprobar clave" }));
    expect(await screen.findByText(/no de Google Gemini/)).toBeInTheDocument();
    expect(peticiones.some((p) => p.url.endsWith("/acceso-ia/modelos"))).toBe(false);
  });

  it("muestra el estado, prueba la conexión y explica un error del proveedor", async () => {
    acceso = LISTO;
    montar();
    const probar = await screen.findByRole("button", { name: "Probar conexión" });
    expect(screen.getByText("Conectado")).toBeInTheDocument();
    fireEvent.click(probar);
    expect(await screen.findByText(/La conexión funciona/)).toBeInTheDocument();

    responderProbar = () => respuesta(422, { error: "El proveedor no aceptó la clave. Revisa que esté completa y vigente.", codigo: "clave-invalida" });
    fireEvent.click(screen.getByRole("button", { name: "Probar conexión" }));
    expect(await screen.findByText(/no aceptó la clave/)).toBeInTheDocument();
    // Un error del proveedor no cierra la sesión.
    expect(useSesion.getState().usuario).not.toBeNull();
  });

  it("cambia de modelo usando la clave guardada", async () => {
    acceso = LISTO;
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Cambiar modelo" }));
    fireEvent.click(await screen.findByRole("option", { name: /Gemini/ }));
    fireEvent.click(screen.getByRole("button", { name: "Usar este modelo" }));
    await screen.findByRole("button", { name: "Probar conexión" });
    expect(peticiones.find((p) => p.url.endsWith("/acceso-ia/modelos"))?.cuerpo).toEqual({ proveedor: "openrouter" });
    expect(peticiones.find((p) => p.metodo === "PUT")?.cuerpo).toEqual({ proveedor: "openrouter", modelo: "google/gemini" });
  });

  it("elimina el acceso después de confirmar", async () => {
    acceso = LISTO;
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar" }));
    const dialogo = await screen.findByRole("dialog", { name: "¿Eliminar tu acceso a IA?" });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Eliminar acceso" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "¿Qué proveedor usarás?" })).toBeInTheDocument());
    expect(peticiones.some((p) => p.metodo === "DELETE")).toBe(true);
  });

  it("avisa qué datos se envían al proveedor y que el uso se cobra a la cuenta", async () => {
    montar();
    await screen.findByRole("heading", { name: "¿Qué proveedor usarás?" });
    expect(screen.getByText("El uso se cobra a tu cuenta")).toBeInTheDocument();
    expect(screen.getByText(/minimundo del ejercicio, su diagrama de referencia y tu solución/)).toBeInTheDocument();
  });
});
