import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EVENTO_RECORRIDO } from "../../src/diagramador/Barras";
import { Diagramador } from "../../src/diagramador/Diagramador";

describe("recorrido guiado del diagramador", () => {
  it("se inicia a pedido, avanza por los pasos y se cierra con Esc", async () => {
    render(
      <div style={{ width: 1000, height: 700 }}>
        <Diagramador titulo="Prueba" />
      </div>,
    );
    act(() => {
      window.dispatchEvent(new CustomEvent(EVENTO_RECORRIDO));
    });
    expect(await screen.findByRole("dialog", { name: "Las figuras de Chen" })).toBeInTheDocument();
    expect(screen.getByText("Paso 1 de 4")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(await screen.findByRole("dialog", { name: "El lienzo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(await screen.findByRole("dialog", { name: "Las figuras de Chen" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Las figuras de Chen" })).toBeNull();
  });
});
