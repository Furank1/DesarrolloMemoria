import type { PanelDocente } from "@der/shared";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const docente = { id: 1, nombre: "Renata Docente", correo: "r@u.cl", rol: "docente", estado: "activa" };

const PANEL: PanelDocente = {
  grupos: [
    {
      id: 4,
      nombre: "Sección 1",
      integrantes: 10,
      ejercicios: 4,
      avance: 0.475,
      porNivel: [
        { nivel: "basico", integrantes: 6 },
        { nivel: "intermedio", integrantes: 4 },
      ],
      activos: 3,
    },
    { id: 3, nombre: "Taller", integrantes: 6, ejercicios: 0, avance: null, porNivel: [], activos: 0 },
  ],
  semana: {
    estudiantesActivos: { actual: 5, anterior: 5 },
    completados: { actual: 8, anterior: 10 },
    retroalimentaciones: { actual: 4, anterior: 1 },
  },
};

let panel: PanelDocente;

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  panel = PANEL;
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada);
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: docente });
    if (url.endsWith("/panel")) return respuesta(200, { panel });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar() {
  return render(
    <MemoryRouter initialEntries={["/docente"]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

const seccion = (nombre: string) => screen.getByRole("region", { name: nombre });

describe("Panel del docente (cliente)", () => {
  it("muestra primero los grupos y después la semana, sin otros bloques", async () => {
    montar();
    const grupos = await screen.findByRole("region", { name: "Grupos" });
    const semana = seccion("Esta semana");
    expect(grupos.compareDocumentPosition(semana) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Requiere atención" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Dónde se traban" })).toBeNull();
  });

  it("resume cada grupo y lleva a su avance o a armar su ruta", async () => {
    montar();
    const grupos = await screen.findByRole("region", { name: "Grupos" });
    const grupo = within(grupos).getByRole("link", { name: /Sección 1/ });
    expect(grupo).toHaveAttribute("href", "/docente/grupos/4?vista=avance");
    // La fila entera es el enlace: integrantes, ejercicios, actividad, nivel alcanzado y avance.
    expect(grupo).toHaveTextContent("10 integrantes · 4 ejercicios, 3 trabajaron esta semana");
    expect(within(grupo).getByText("48 %")).toBeInTheDocument();
    expect(within(grupo).getByRole("img", { name: "Nivel alcanzado: 6 en Básico, 4 en Intermedio." })).toBeInTheDocument();
    // Un grupo con integrantes y sin ruta lo dice en su fila.
    const taller = within(grupos).getByRole("link", { name: /Taller/ });
    expect(taller).toHaveAttribute("href", "/docente/grupos/3?vista=ruta");
    expect(taller).toHaveTextContent("Armar ruta");
  });

  it("compara cada cifra de la semana con la anterior", async () => {
    montar();
    await screen.findByRole("region", { name: "Grupos" });
    const semana = seccion("Esta semana");
    expect(within(semana).getByText("Igual que la semana anterior")).toBeInTheDocument();
    expect(within(semana).getByText("2 menos que la semana anterior")).toBeInTheDocument();
    expect(within(semana).getByText("3 más que la semana anterior")).toBeInTheDocument();
    expect(within(semana).queryByText(/niveles desbloqueados/)).toBeNull();
  });

  it("sin grupos invita a crear el primero", async () => {
    panel = { ...PANEL, grupos: [] };
    montar();
    expect(await screen.findByRole("link", { name: "Crea el primero" })).toHaveAttribute("href", "/docente/grupos");
  });
});
