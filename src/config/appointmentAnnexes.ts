// Archivos que acepta el backend como anexo de una cita: documentos e imágenes. Se validan
// por Content-Type y un archivo vacío devuelve 400. Extensión -> Content-Type que espera el backend.
const ANNEX_MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

const ANNEX_ALLOWED_MIME_TYPES = Object.values(ANNEX_MIME_BY_EXTENSION);

// Valor para el atributo `accept` del input de archivos
export const ANNEX_ACCEPT = [
  ...Object.keys(ANNEX_MIME_BY_EXTENSION).map((extension) => `.${extension}`),
  ...ANNEX_ALLOWED_MIME_TYPES,
].join(",");

// Texto para avisar al usuario qué puede adjuntar
export const ANNEX_TYPES_HINT =
  "PDF, Word, Excel, texto (.txt) o imágenes (JPG, PNG, GIF, WebP)";

const getExtension = (fileName: string) =>
  fileName.includes(".") ? (fileName.split(".").pop() ?? "").toLowerCase() : "";

// Content-Type con el que se enviará el archivo (null si no es un documento permitido).
// Algunos navegadores/sistemas no informan el tipo de los .docx/.xlsx (llega vacío o como
// octet-stream); en ese caso se deduce de la extensión.
const resolveAnnexContentType = (file: File): string | null => {
  if (ANNEX_ALLOWED_MIME_TYPES.includes(file.type)) return file.type;

  if (!file.type || file.type === "application/octet-stream") {
    return ANNEX_MIME_BY_EXTENSION[getExtension(file.name)] ?? null;
  }

  return null;
};

// Valida un archivo elegido por el usuario antes de subirlo. Devuelve el archivo listo
// para enviar (con el Content-Type correcto) o el motivo por el que se rechaza.
export const prepareAnnexFile = (
  file: File,
): { file: File } | { error: string } => {
  if (file.size === 0) return { error: "archivo vacío" };

  const contentType = resolveAnnexContentType(file);
  if (!contentType) return { error: "tipo no permitido" };

  if (contentType === file.type) return { file };

  return {
    file: new File([file], file.name, {
      type: contentType,
      lastModified: file.lastModified,
    }),
  };
};
