// A drawing becomes a picture on the visitor's own device, and only when they tap a save button. Nothing is sent.
// As data: and not as blob:, because the sites' own rules (Content-Security-Policy) let a picture in as data only.

/** @param {string} drawing an SVG @param {string} name of the file @returns {Promise<void>} */
export async function savePicture(drawing, name) {
  const image = new Image(), canvas = document.createElement('canvas');
  image.src = 'data:image/svg+xml,' + encodeURIComponent(drawing);
  await image.decode();
  canvas.width = canvas.height = 1080;
  /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')).drawImage(image, 0, 0, 1080, 1080);
  /** @type {Blob} */
  const file = await new Promise((done, fail) => canvas.toBlob((blob) => blob ? done(blob) : fail(new Error('no picture')), 'image/png'));
  const link = document.createElement('a'), address = URL.createObjectURL(file);
  Object.assign(link, { href: address, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
