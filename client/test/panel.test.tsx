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
  atencion: {
    sinGrupo: [
      { id: 5, nombre: "Ana" },
      { id: 6, nombre: "Beto" },
      { id: 7, nombre: "Caro" },
      { id: 8, nombre: "Dani" },
    ],
    rutasVacias: [{ id: 3, nombre: "Taller", integrantes: 6 }],
    sinActividad: [
      {
        grupo: { id: 4, nombre: "Sección 1" },
        estudiantes: [
          { id: 9, nombre: "Eli", ultimaActividad: "2026-10-01 10:00:00" },
          { id: 10, nombre: "Fran", ultimaActividad: null },
        ],
      },
    ],
    borradores: [{ id: 2, titulo: "Agencia de viajes" }],
  },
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
  ],
  trabados: [{ id: 1, titulo: "Biblioteca", dificultad: "basico", empezados: 8, terminados: 3 }],
  semana: {
    completados: { actual: 8, anterior: 10 },
    niveles: { actual: 2, anterior: 1 },
    estudiantesActivos: { actual: 5, anterior: 5 },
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
  it("lista lo que requiere atención, cada cosa con el enlace donde se resuelve", async () => {
    montar();
    const atencion = await screen.findByRole("region", { name: "Requiere atención" });
    expect(within(atencion).getByText("Estudiantes sin grupo")).toBeInTheDocument();
    expect(within(atencion).getByText(/Ana, Beto, Caro y 1 más/)).toBeInTheDocument();
    expect(within(atencion).getByRole("link", { name: /Armar ruta/ })).toHaveAttribute("href", "/docente/grupos/3?vista=ruta");
    expect(within(atencion).getByText("Integrantes de Sección 1 sin actividad hace más de 7 días")).toBeInTheDocument();
    expect(within(atencion).getByText(/Eli y Fran\. 1 no ha empezado la ruta\./)).toBeInTheDocument();
    expect(within(atencion).getByRole("link", { name: /Ver quiénes/ })).toHaveAttribute("href", "/docente/grupos/4?vista=avance&filtro=inactivos");
    expect(within(atencion).getByRole("link", { name: /Revisar/ })).toHaveAttribute("href", "/docente/ejercicios?estado=borrador");
  });

  it("sin pendientes lo dice en el saludo y en el bloque de atención", async () => {
    panel = { ...PANEL, atencion: { sinGrupo: [], rutasVacias: [], sinActividad: [], borradores: [] } };
    montar();
    const atencion = await screen.findByRole("region", { name: "Requiere atención" });
    expect(within(atencion).queryByRole("link")).toBeNull();
    expect(screen.getByText("Nada espera tu revisión.")).toBeInTheDocument();
  });

  it("resume cada grupo, los ejercicios trabados y la semana", async () => {
    montar();
    const grupo = within(await screen.findByRole("region", { name: "Grupos" })).getByRole("link", { name: /Sección 1/ });
    expect(grupo).toHaveAttribute("href", "/docente/grupos/4?vista=avance");
    // La fila entera es el enlace: integrantes, ejercicios, actividad, nivel alcanzado y avance.
    expect(grupo).toHaveTextContent("10 integrantes · 4 ejercicios, 3 trabajaron esta semana");
    expect(within(grupo).getByText("48 %")).toBeInTheDocument();
    expect(within(grupo).getByRole("img", { name: "Nivel alcanzado: 6 en Básico, 4 en Intermedio." })).toBeInTheDocument();

    expect(within(seccion("Dónde se traban")).getByText(/de 8 sin terminar/).parentElement).toHaveTextContent("5 de 8 sin terminar");

    const semana = seccion("Esta semana");
    expect(within(semana).getByText("2 menos que la semana anterior")).toBeInTheDocument();
    expect(within(semana).getByText("Igual que la semana anterior")).toBeInTheDocument();
    expect(within(semana).getByText("3 más que la semana anterior")).toBeInTheDocument();
  });
});
