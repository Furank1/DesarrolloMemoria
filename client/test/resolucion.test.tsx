import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";
import { useAccesoIA } from "../src/ia/estado";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const estudiante = { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", rol: "estudiante", estado: "activa" };
const RESOLUCION = {
  ejercicio: { id: 2, titulo: "Clínica", minimundo: "Una clínica atiende mascotas.", dificultad: "intermedio" },
  diagrama: { id: 9, titulo: "Clínica", enunciado: "", ejercicioId: 2, contenido: { version: 1, nodos: [], aristas: [] }, actualizadoEn: "2026-10-08 12:00:00" },
  terminadoEn: null,
};

let peticiones: { metodo: string; url: string; cuerpo?: unknown }[];

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null, cargando: false });
  peticiones = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    peticiones.push({ metodo, url, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso: { estado: "sin-configurar", proveedor: null, modelo: null, sufijo: null, verificadoEn: null, actualizadoEn: null } });
    if (url.endsWith("/resolucion/2") && metodo === "POST") return respuesta(200, RESOLUCION);
    if (url.endsWith("/resolucion/2/terminado")) return respuesta(200, { terminadoEn: "2026-10-08 13:00:00" });
    if (url.endsWith("/diagramas/9")) return respuesta(200, { diagrama: RESOLUCION.diagrama });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HU-13 ejercicios del estudiante", () => {
  it("abre un ejercicio con su minimundo y lo marca como terminado", async () => {
    montar("/estudiante/ejercicios/2");
    expect(await screen.findByRole("heading", { name: "Clínica" })).toBeInTheDocument();
    expect(screen.getByText("Una clínica atiende mascotas.")).toBeInTheDocument();
    const interruptor = screen.getByRole("switch", { name: "Terminado" });
    expect(interruptor).toHaveAttribute("aria-checked", "false");
    fireEvent.click(interruptor);
    expect(interruptor).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(peticiones.find((p) => p.url.endsWith("/terminado"))?.cuerpo).toEqual({ terminado: true }));
  });

  it("muestra un error claro si el ejercicio no está disponible", async () => {
    montar("/estudiante/ejercicios/77");
    expect(await screen.findByRole("heading", { name: "No se pudo abrir el ejercicio" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a mis grupos" })).toHaveAttribute("href", "/estudiante/grupos");
  });

  it("vuelve al grupo desde cuya ruta se abrió (HU-16)", async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/estudiante/ejercicios/2", state: { titulo: "Clínica", grupo: { id: 4, nombre: "Sección 1" } } }]}>
        <Routes>
          <Route path="/*" element={<App />} />
        </Routes>
      </MemoryRouter>,
    );
    // El esqueleto ya muestra el título que viaja con la navegación; el minimundo llega con el ejercicio.
    expect(await screen.findByText("Una clínica atiende mascotas.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sección 1" })).toHaveAttribute("href", "/estudiante/grupos/4");
  });
});
