import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";

/*
 * Las vistas pesadas se cargan de forma diferida (vistasDiferidas.ts): la
 * primera vez, compilar el diagramador en el entorno de pruebas toma más que
 * el segundo que testing-library espera por defecto.
 */
configure({ asyncUtilTimeout: 5000 });

/*
 * Las animaciones no aportan nada a las pruebas y harían esperar a que termine
 * cada salida antes de retirar un elemento: se resuelven al instante.
 */
MotionGlobalConfig.skipAnimations = true;

/* jsdom no implementa estas API del navegador; Radix y Motion las consultan. */
if (!window.matchMedia) {
  window.matchMedia = (consulta: string) =>
    ({
      matches: false,
      media: consulta,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
Element.prototype.scrollIntoView ??= function () {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= function () {};
Element.prototype.releasePointerCapture ??= function () {};
class IntersectionObserverSimulado {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.IntersectionObserver ??= IntersectionObserverSimulado as unknown as typeof IntersectionObserver;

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
