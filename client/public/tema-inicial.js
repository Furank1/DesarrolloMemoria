// Aplica el tema antes de pintar (la lógica completa está en src/estado/tema.ts).
// Es un archivo aparte, y no un script en línea, para que la política de
// seguridad de contenido (CSP) del servidor pueda prohibir los scripts en línea.
(function () {
  var tema = "claro";
  try {
    var guardada = localStorage.getItem("der.tema");
    if (guardada === "oscuro") tema = guardada;
    else if (guardada === "sistema" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) tema = "oscuro";
  } catch {
    // Sin almacenamiento: se queda el tema claro.
  }
  document.documentElement.dataset.tema = tema;
})();
