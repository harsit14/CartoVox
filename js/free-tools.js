/* Shared browser-only export actions for the free tools. */
const toolOutput = (() => {
  const status = document.querySelector(".tool-status");
  function announce(message) {
    status.replaceChildren(message);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      announce("Copied to clipboard.");
    } catch {
      const field = document.createElement("textarea");
      field.readOnly = true;
      field.setAttribute("aria-label", "Text to copy");
      field.value = text;
      announce("Copy the selected text.");
      status.append(field);
      field.focus();
      field.select();
    }
  }
  function download(blob, file) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = file;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function rasterise(svg, width, height, file) {
    try {
      const image = new Image();
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      if (!blob) throw new Error();
      download(blob, file);
    } catch {
      announce("PNG export failed. Try downloading the SVG.");
    }
  }
  return { announce, copy, download, rasterise };
})();

// Reproducible terrain and star fields, independent of the browser's random sequence.
function seededRandom(seed) {
  let hash = 2166136261;
  for (const ch of seed) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
  return () => {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    return hash / 4294967296;
  };
}

function saveCanvas(canvas, file) {
  canvas.toBlob(blob => {
    if (blob) toolOutput.download(blob, file);
    else toolOutput.announce("The browser could not export this picture.");
  });
}
