import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const estudiante = { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", rol: "estudiante", estado: "activa" };

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada);
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/diagramas")) return respuesta(200, { diagramas: [{ id: 7, titulo: "Biblioteca", elementos: 1, creadoEn: "2026-09-28 10:00:00", actualizadoEn: "2026-09-28 12:00:00" }] });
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

describe("paleta de comandos", () => {
  it("se abre con Ctrl+K, busca sin tildes y navega", async () => {
    montar("/estudiante");
    await screen.findByRole("heading", { name: /Hola, Camila/ });
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const paleta = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    fireEvent.change(within(paleta).getByRole("combobox"), { target: { value: "practica" } });
    fireEvent.click(await within(paleta).findByRole("option", { name: /Práctica libre/ }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Práctica libre" })).toBeInTheDocument());
  });

  it("muestra lo reciente y la acción de crear abre el diálogo de la vista", async () => {
    montar("/estudiante");
    await screen.findByRole("heading", { name: /Hola, Camila/ });
    fireEvent.click(screen.getByRole("button", { name: /Buscar o ir a/ }));
    const paleta = await screen.findByRole("dialog", { name: "Paleta de comandos" });
    expect(await within(paleta).findByRole("option", { name: /Biblioteca/ })).toBeInTheDocument();
    fireEvent.click(within(paleta).getByRole("option", { name: /Nuevo diagrama de práctica/ }));
    expect(await screen.findByRole("dialog", { name: "Nuevo diagrama de práctica" })).toBeInTheDocument();
  });
});
