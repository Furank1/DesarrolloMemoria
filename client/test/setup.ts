import "@testing-library/jest-dom/vitest";

/*
 * jsdom no mide ni observa elementos. React Flow lo necesita para ubicar nodos
 * y aristas, así que se simula como indica su guía de pruebas.
 */
class ResizeObserverSimulado {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const el = target as HTMLElement;
    const contentRect = { width: el.offsetWidth, height: el.offsetHeight } as DOMRectReadOnly;
    this.callback([{ target, contentRect } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve() {}
  disconnect() {}
}

class DOMMatrixReadOnlySimulado {
  m22: number;
  constructor(transform?: string) {
    const escala = transform?.match(/scale\(([1-9.]+)\)/)?.[1];
    this.m22 = escala !== undefined ? Number(escala) : 1;
  }
}

globalThis.ResizeObserver = ResizeObserverSimulado as unknown as typeof ResizeObserver;
globalThis.DOMMatrixReadOnly = DOMMatrixReadOnlySimulado as unknown as typeof DOMMatrixReadOnly;
Object.defineProperties(HTMLElement.prototype, {
  offsetHeight: {
    get(this: HTMLElement) {
      return parseFloat(this.style.height) || 40;
    },
  },
  offsetWidth: {
    get(this: HTMLElement) {
      return parseFloat(this.style.width) || 120;
    },
  },
});
(SVGElement.prototype as unknown as { getBBox: () => DOMRect }).getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 }) as DOMRect;
