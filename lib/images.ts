import { readdirSync } from "node:fs";
import { join } from "node:path";

const facesDirectory = join(process.cwd(), "public", "faces");
const imageFiles = readdirSync(facesDirectory, { withFileTypes: true })
  .filter(
    (file) =>
      file.isFile() && /\.(avif|gif|jpe?g|png|webp)$/i.test(file.name)
  )
  .map((file) => file.name)
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));

export const images = imageFiles.map((file, index) => ({
  id: file.replace(/\.[^.]+$/, ""),
  src: `/faces/${encodeURIComponent(file)}`,
  alt: `Course mate portrait ${index + 1}`,
}));