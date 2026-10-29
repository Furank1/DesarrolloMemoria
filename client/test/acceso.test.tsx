import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";

function respuesta(estado: number, cuerpo: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

beforeEach(() => {
  guardarToken(null);
  useSesion.setState({ usuario: null, cargando: true });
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

describe("HU-01 registro (cliente)", () => {
  it("no ofrece elegir el rol y valida antes de llamar a la API", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    montar("/registro");
    await screen.findByRole("heading", { name: "Crea tu cuenta" });
    expect(screen.queryByLabelText(/rol/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    expect(await screen.findByText(/al menos 8 caracteres/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("HU-03 recuperación (cliente)", () => {
  it("tras solicitar el enlace muestra la confirmación en lugar del formulario", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => respuesta(200, { mensaje: "Si el correo está registrado, te enviamos un enlace." }));
    montar("/recuperar");
    fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "c@u.cl" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));
    expect(await screen.findByText(/te enviamos un enlace/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar enlace" })).toBeNull();
  });

  it("sin token en el enlace no muestra el formulario", async () => {
    montar("/restablecer");
    expect(await screen.findByText(/El enlace no es válido/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
  });

  it("avisa si las contraseñas no coinciden, sin llamar a la API", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    montar("/restablecer?token=abc");
    fireEvent.change(await screen.findByLabelText("Nueva contraseña"), { target: { value: "OtraClave456" } });
    fireEvent.change(screen.getByLabelText("Repetir contraseña"), { target: { value: "OtraClave457" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("con éxito vuelve al inicio de sesión con un mensaje", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
    montar("/restablecer?token=abc");
    fireEvent.change(await screen.findByLabelText("Nueva contraseña"), { target: { value: "OtraClave456" } });
    fireEvent.change(screen.getByLabelText("Repetir contraseña"), { target: { value: "OtraClave456" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
    expect(await screen.findByText(/Contraseña actualizada/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inicia sesión" })).toBeInTheDocument();
  });
});

describe("HU-04 perfil (cliente)", () => {
  const camila = { id: 2, nombre: "Camila Rojas", correo: "c@u.cl", rol: "estudiante", estado: "activa" };

  beforeEach(() => guardarToken("t"));

  it("guardar un nombre nuevo lo refleja en el menú de la cuenta", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
      if (String(entrada).endsWith("/perfil")) return respuesta(200, { usuario: { ...camila, nombre: "Camila Soto" } });
      return respuesta(200, { usuario: camila });
    });
    montar("/perfil");
    fireEvent.change(await screen.findByLabelText("Nombre completo"), { target: { value: "Camila Soto" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Datos actualizados.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Camila Soto · Estudiante/ })).toBeInTheDocument();
  });

  it("pide la contraseña actual solo al modificar el correo", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() => respuesta(200, { usuario: camila }));
    montar("/perfil");
    const correo = await screen.findByLabelText("Correo electrónico");
    expect(document.getElementById("contrasenaActual")).toBeNull();
    fireEvent.change(correo, { target: { value: "otro@u.cl" } });
    expect(document.getElementById("contrasenaActual")).not.toBeNull();
  });

  it("avisa si las contraseñas nuevas no coinciden, sin llamar a la API", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(() => respuesta(200, { usuario: camila }));
    montar("/perfil");
    fireEvent.change(await screen.findByLabelText("Contraseña actual"), { target: { value: "Segura123" } });
    fireEvent.change(screen.getByLabelText("Nueva contraseña"), { target: { value: "OtraClave456" } });
    fireEvent.change(screen.getByLabelText("Repetir nueva contraseña"), { target: { value: "OtraClave457" } });
    const llamadasPrevias = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(fetchMock.mock.calls.length).toBe(llamadasPrevias);
  });
});

describe("HU-02 sesión (cliente)", () => {
  it("sin sesión, una ruta protegida redirige al acceso", async () => {
    montar("/docente");
    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeInTheDocument();
  });

  it("al entrar, dirige a la vista del rol y la barra superior muestra su menú", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
      const url = String(entrada);
      if (url.endsWith("/auth/login")) {
        return respuesta(200, { token: "t", usuario: { id: 1, nombre: "Renzo Angles", correo: "r@u.cl", rol: "docente", estado: "activa" } });
      }
      return respuesta(404, { error: "no" });
    });
    montar("/login");
    fireEvent.change(await screen.findByLabelText("Correo"), { target: { value: "r@u.cl" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "Docente123" } });
    fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
    expect(await screen.findByRole("heading", { name: /^(Buenos días|Buenas tardes|Buenas noches), Renzo$/ })).toBeInTheDocument();
    const menu = screen.getByRole("navigation", { name: "Principal" });
    expect(within(menu).getByRole("link", { name: "Cuentas" })).toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: "Práctica libre" })).toBeNull();
  });

  it("un estudiante no puede entrar a una ruta de docente", async () => {
    guardarToken("t");
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      respuesta(200, { usuario: { id: 2, nombre: "Camila Rojas", correo: "c@u.cl", rol: "estudiante", estado: "activa" } }),
    );
    montar("/docente/cuentas");
    expect(await screen.findByRole("heading", { name: /Hola, Camila/ })).toBeInTheDocument();
  });

  it("cerrar sesión avisa al servidor y descarta el token", async () => {
    guardarToken("t");
    const pedidos: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
      pedidos.push(String(entrada));
      if (String(entrada).endsWith("/auth/logout")) return Promise.resolve(new Response(null, { status: 204 }));
      return respuesta(200, { usuario: { id: 2, nombre: "Camila Rojas", correo: "c@u.cl", rol: "estudiante", estado: "activa" } });
    });
    montar("/estudiante");
    await screen.findByRole("heading", { name: /Hola, Camila/ });
    // El menú de la cuenta es un flotante de Radix, que en jsdom tarda minutos en ubicarse: aquí se prueba
    // lo que hace su opción «Cerrar sesión»; el recorrido completo por el menú está en e2e/sesion.spec.ts.
    await useSesion.getState().salir();
    expect(pedidos.some((u) => u.endsWith("/auth/logout"))).toBe(true);
    expect(localStorage.getItem("der.token")).toBeNull();
    expect(useSesion.getState().usuario).toBeNull();
  });
});
