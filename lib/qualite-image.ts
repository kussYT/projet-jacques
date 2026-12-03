import sharp from "sharp";

// Des seuils indicatifs pour signaler les images manifestement difficiles à lire.
export async function motifQualiteImage(contenu: Buffer) {
  try {
    const image = sharp(contenu, { limitInputPixels: 24_000_000, failOn: "error" });
    const { width = 0, height = 0 } = await image.metadata();
    if (Math.min(width, height) < 400 || Math.max(width, height) < 650) {
      return "Image trop petite. Reprends la photo de près en gardant les quatre coins visibles.";
    }
    const gris = image.rotate().flatten({ background: "#ffffff" }).resize({ width: 650, height: 650, fit: "inside" }).greyscale();
    const { data, info } = await gris.raw().toBuffer({ resolveWithObject: true });
    const luminance = data.reduce((total, pixel) => total + pixel, 0) / data.length;
    if (luminance < 45) return "Image trop sombre. Reprends la photo dans un endroit bien éclairé.";
    let contraste = 0;
    for (const pixel of data) contraste += (pixel - luminance) ** 2;
    if (Math.sqrt(contraste / data.length) < 14) {
      return "Contraste insuffisant. Évite les reflets et vérifie que le texte est visible.";
    }
    let contours = 0;
    for (let y = 1; y < info.height - 1; y++) {
      for (let x = 1; x < info.width - 1; x++) {
        const i = y * info.width + x;
        const laplacien = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - info.width] - data[i + info.width];
        contours += laplacien ** 2;
      }
    }
    if (contours / data.length < 24) return "Image probablement floue. Fais la mise au point sur le texte avant de reprendre la photo.";
    return null;
  } catch {
    return "Image illisible ou trop volumineuse à décoder. Reprends la photo en JPEG ou PNG.";
  }
}
