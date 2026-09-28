import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ESPERA_GUARDADO_MS, useGuardado } from "../../src/diagramador/useGuardado";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function montar(guardar = vi.fn(async (_v: { n: number }) => undefined)) {
  const r = renderHook(() => useGuardado({ n: 0 }, guardar));
  return { ...r, guardar };
}

/** Deja correr la espera y las promesas del guardado. */
async function esperar(ms = ESPERA_GUARDADO_MS) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("HU-09 guardado automático", () => {
  it("agrupa una ráfaga de cambios en un solo guardado, con el último valor", async () => {
    const { result, guardar } = montar();
    act(() => {
      result.current.alCambiar({ n: 1 });
      result.current.alCambiar({ n: 2 });
      result.current.alCambiar({ n: 3 });
    });
    expect(result.current.estado).toBe("pendiente");
    await esperar(ESPERA_GUARDADO_MS - 100);
    expect(guardar).not.toHaveBeenCalled();
    await esperar(100);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ n: 3 });
    expect(result.current.estado).toBe("guardado");
  });

  it("no guarda si el valor no cambió o volvió a lo guardado", async () => {
    const { result, guardar } = montar();
    act(() => result.current.alCambiar({ n: 0 }));
    expect(result.current.estado).toBe("guardado");
    act(() => {
      result.current.alCambiar({ n: 5 });
      result.current.alCambiar({ n: 0 });
    });
    expect(result.current.estado).toBe("guardado");
    await esperar();
    expect(guardar).not.toHaveBeenCalled();
  });

  it("informa el error y permite reintentar", async () => {
    const guardar = vi.fn(async (_v: { n: number }) => undefined).mockRejectedValueOnce(new Error("sin red"));
    const { result } = montar(guardar);
    act(() => result.current.alCambiar({ n: 1 }));
    await esperar();
    expect(result.current.estado).toBe("error");
    await act(async () => {
      result.current.guardarAhora();
      await vi.runAllTimersAsync();
    });
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(result.current.estado).toBe("guardado");
  });

  it("guardar ahora no espera", async () => {
    const { result, guardar } = montar();
    act(() => result.current.alCambiar({ n: 7 }));
    await act(async () => {
      result.current.guardarAhora();
      await Promise.resolve();
    });
    expect(guardar).toHaveBeenCalledWith({ n: 7 });
  });

  it("al desmontar envía lo pendiente", () => {
    const { result, guardar, unmount } = montar();
    act(() => result.current.alCambiar({ n: 9 }));
    unmount();
    expect(guardar).toHaveBeenCalledWith({ n: 9 });
  });
});
