/**
 * Opens a chosen document ON THIS DEVICE and gets it ready to be read:
 *   - a PDF: its words are taken out here (the PDF file itself is never sent anywhere).
 *     A PDF with a password is opened here too; the password never leaves the device.
 *     A scanned PDF (pictures, no words) is turned into pictures of its first pages.
 *   - photos: made smaller, so they send quickly even on a slow connection.
 * Nothing here talks to the internet.
 */

export type DocumentContent = { text: string } | { images: string[] };

export const MAX_PHOTOS = 3;
export const MAX_PDF_BYTES = 15 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 20 * 1024 * 1024;
const MAX_PAGES = 12; // pages of a PDF that are looked at
const MAX_TEXT = 30_000; // characters taken from a PDF (the server reads the first part)
const MIN_TEXT = 20; // fewer letters than this means the PDF is a scan
const PHOTO_SIDE = 1600; // longest side of a photo after making it smaller, in pixels
const MAX_PHOTO_CHARS = 1_300_000; // the server accepts a little more than this per photo

/** The PDF needs a password (or the one given was wrong). */
export class NeedsPassword extends Error {
  wrong: boolean;
  constructor(wrong: boolean) {
    super("password");
    this.wrong = wrong;
  }
}

/** The file can't be used. `reason` picks the message shown to the person. */
export class CannotRead extends Error {
  reason: "type" | "size" | "count" | "broken";
  constructor(reason: CannotRead["reason"]) {
    super(reason);
    this.reason = reason;
  }
}

const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);
const isPhoto = (f: File) => ["image/jpeg", "image/png", "image/webp"].includes(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name);

/** Checks the chosen files before any work is done: one PDF, or up to 3 photos. */
export function checkFiles(files: File[]): void {
  if (files.length === 0) throw new CannotRead("type");
  if (files.some(isPdf)) {
    if (files.length > 1) throw new CannotRead("count");
    if (files[0].size > MAX_PDF_BYTES) throw new CannotRead("size");
    return;
  }
  if (!files.every(isPhoto)) throw new CannotRead("type");
  if (files.length > MAX_PHOTOS) throw new CannotRead("count");
  if (files.some((f) => f.size > MAX_PHOTO_BYTES)) throw new CannotRead("size");
}

export async function readFiles(files: File[], password?: string): Promise<DocumentContent> {
  checkFiles(files);
  if (isPdf(files[0])) return readPdf(files[0], password);
  return { images: await Promise.all(files.map(smallerPhoto)) };
}

// ---------- PDFs ----------

type TextItem = { str?: string; transform?: number[]; hasEOL?: boolean };

/** The words of one PDF page as lines: words at the same height are one line (a row of a table stays together). */
export function pageLines(items: TextItem[]): string {
  const lines: { y: number; parts: { x: number; str: string }[] }[] = [];
  for (const item of items) {
    const str = (item.str ?? "").trim();
    if (!str) continue;
    const [x, y] = [item.transform?.[4] ?? 0, item.transform?.[5] ?? 0];
    let line = lines.find((l) => Math.abs(l.y - y) <= 2);
    if (!line) lines.push((line = { y, parts: [] }));
    line.parts.push({ x, str });
  }
  return lines
    .sort((a, b) => b.y - a.y) // a PDF counts height from the bottom of the page
    .map((l) => l.parts.sort((a, b) => a.x - b.x).map((p) => p.str).join(" "))
    .join("\n");
}

async function readPdf(file: File, password?: string): Promise<DocumentContent> {
  // Loaded only when a PDF is chosen, so the rest of the app stays small and fast.
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password });
  try {
    const pdf = await task.promise;
    const pages = Math.min(pdf.numPages, MAX_PAGES);
    let text = "";
    for (let n = 1; n <= pages && text.length < MAX_TEXT; n++) {
      const page = await pdf.getPage(n);
      text += `${pageLines((await page.getTextContent()).items as TextItem[])}\n`;
    }
    if (text.replace(/\s/g, "").length >= MIN_TEXT) return { text: text.slice(0, MAX_TEXT) };

    // No words: the PDF is a scan. Its first pages become pictures.
    const images: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PHOTOS); n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, PHOTO_SIDE / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      images.push(asJpeg(canvas));
    }
    return { images };
  } catch (e) {
    if (e instanceof NeedsPassword) throw e;
    const err = e as { name?: string; code?: number };
    if (err?.name === "PasswordException") throw new NeedsPassword(err.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD);
    throw new CannotRead("broken");
  } finally {
    task.destroy().catch(() => undefined);
  }
}

// ---------- photos ----------

/** The size a photo is made, keeping its shape: the longest side becomes at most `side` pixels. */
export function fitInside(width: number, height: number, side = PHOTO_SIDE): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function asJpeg(canvas: HTMLCanvasElement): string {
  for (const quality of [0.82, 0.65, 0.45]) {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.length <= MAX_PHOTO_CHARS) return url;
  }
  throw new CannotRead("size");
}

function smallerPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new CannotRead("broken"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new CannotRead("broken"));
      img.onload = () => {
        try {
          const size = fitInside(img.naturalWidth, img.naturalHeight);
          const canvas = document.createElement("canvas");
          canvas.width = size.width;
          canvas.height = size.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new CannotRead("broken");
          ctx.fillStyle = "#fff"; // see-through parts of a PNG become white, not black
          ctx.fillRect(0, 0, size.width, size.height);
          ctx.drawImage(img, 0, 0, size.width, size.height);
          resolve(asJpeg(canvas));
        } catch (e) {
          reject(e instanceof CannotRead ? e : new CannotRead("broken"));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
