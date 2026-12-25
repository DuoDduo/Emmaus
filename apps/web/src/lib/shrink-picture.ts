const SIDE = 512;
const MAX_BYTES = 1024 * 1024;

/**
 * Makes any picture a phone or computer can open into a small square PNG, so a logo loads
 * fast everywhere. The whole picture is kept: empty space around it stays see-through.
 */
export async function shrinkPicture(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // An SVG may have no size of its own.
    const width = image.naturalWidth || SIDE;
    const height = image.naturalHeight || SIDE;
    const scale = SIDE / Math.max(width, height);
    const png = await draw(image, width * scale, height * scale);
    if (png && png.size <= MAX_BYTES) return png;
    const jpeg = await draw(image, width * scale, height * scale, "#ffffff");
    if (jpeg) return jpeg;
  } catch {
    // Not a picture this browser can open.
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error("This file could not be opened as a picture. Try a PNG or JPEG.");
}

/** On a `background` the result is a JPEG, which is smaller than a PNG for a photograph. */
function draw(
  image: HTMLImageElement,
  width: number,
  height: number,
  background?: string,
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = SIDE;
  canvas.height = SIDE;
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, SIDE, SIDE);
  }
  context.drawImage(image, (SIDE - width) / 2, (SIDE - height) / 2, width, height);
  return new Promise((resolve) =>
    canvas.toBlob(resolve, background ? "image/jpeg" : "image/png", 0.85),
  );
}
