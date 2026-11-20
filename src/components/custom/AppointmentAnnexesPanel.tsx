import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ANNEX_ACCEPT,
  ANNEX_TYPES_HINT,
  prepareAnnexFile,
} from "@/config/appointmentAnnexes";
import {
  useAppointmentAnnexes,
  useUploadAppointmentAnnexes,
} from "@/hooks/useAppointmentsAnnexes";
import type { AppointmentAnnex } from "@/interfaces/appointmentsAnnexesInterface";
import { cn } from "@/lib/utils";
import {
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  UploadCloud,
  X,
} from "lucide-react";

interface AppointmentAnnexesPanelProps {
  appointmentId: number;
  // Sin paciente asignado no se adjuntan documentos (igual que las notas)
  canUpload?: boolean;
}

// Dos archivos son el mismo si coinciden nombre, tamaño y fecha de modificación
const fileKey = (file: File) => `${file.name}-${file.size}-${file.lastModified}`;

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const AnnexFileIcon = ({ name }: { name: string }) => {
  const extension = name.split(".").pop()?.toLowerCase();
  const Icon =
    extension === "xls" || extension === "xlsx" ? FileSpreadsheet : FileText;

  return <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />;
};

const AnnexesContent = ({
  appointmentId,
  canUpload,
}: Required<AppointmentAnnexesPanelProps>) => {
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, isError, error } =
    useAppointmentAnnexes(appointmentId);
  const uploadMutation = useUploadAppointmentAnnexes();

  const annexes: AppointmentAnnex[] = data?.items ?? [];
  const isUploading = uploadMutation.isPending;

  // Los archivos válidos quedan en espera y no se suben hasta confirmar (un anexo subido
  // no se puede eliminar). Los rechazados se avisan juntos en un solo mensaje.
  const addFiles = (incoming: File[]) => {
    const accepted: File[] = [];
    const rejected: string[] = [];

    for (const original of incoming) {
      const result = prepareAnnexFile(original);
      if ("error" in result) {
        rejected.push(`${original.name} (${result.error})`);
      } else {
        accepted.push(result.file);
      }
    }

    if (accepted.length > 0) {
      setPendingFiles((prev) => {
        const next = [...prev];
        for (const file of accepted) {
          if (!next.some((pending) => fileKey(pending) === fileKey(file))) {
            next.push(file);
          }
        }
        return next;
      });
    }

    if (rejected.length > 0) {
      toast.error(
        `No se agregó ${
          rejected.length === 1 ? "1 archivo" : `${rejected.length} archivos`
        }`,
        {
          description: `${rejected.join(", ")}. Solo se aceptan ${ANNEX_TYPES_HINT}.`,
        },
      );
    }
  };

  const removePending = (target: File) => {
    setPendingFiles((prev) =>
      prev.filter((file) => fileKey(file) !== fileKey(target)),
    );
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(e.target.files ?? []));
    // Permite volver a elegir el mismo archivo
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    // Siempre se cancela el comportamiento por defecto: si no, el navegador abre el archivo
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    addFiles(Array.from(e.dataTransfer.files));
  };

  const handleUpload = async () => {
    if (pendingFiles.length === 0 || isUploading) return;
    const count = pendingFiles.length;

    try {
      await uploadMutation.mutateAsync({ appointmentId, files: pendingFiles });
      toast.success(
        count === 1
          ? "Documento subido correctamente"
          : `${count} documentos subidos correctamente`,
      );
      setPendingFiles([]);
    } catch (error) {
      // Los archivos siguen en espera para poder reintentar
      toast.error((error as Error).message || "Error al subir los documentos");
    }
  };

  return (
    <div className="space-y-4">
      {canUpload ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => !isUploading && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              if (!isUploading) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            aria-disabled={isUploading}
            className={cn(
              "flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-4 text-center transition-colors",
              isDragging
                ? "border-primary bg-primary/5"
                : "border-muted-foreground/25 hover:border-primary/50",
              isUploading && "cursor-not-allowed opacity-60",
            )}
          >
            <UploadCloud className="h-5 w-5 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              Arrastra documentos aquí o haz clic para seleccionarlos
            </span>
            <span className="text-xs text-muted-foreground">
              {ANNEX_TYPES_HINT}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ANNEX_ACCEPT}
            className="hidden"
            onChange={handleInputChange}
            disabled={isUploading}
          />

          {pendingFiles.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Listos para subir
              </p>
              <ul className="space-y-1.5">
                {pendingFiles.map((file) => (
                  <li
                    key={fileKey(file)}
                    className="flex items-center gap-2 rounded-md border border-dashed p-2"
                  >
                    <AnnexFileIcon name={file.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm" title={file.name}>
                        {file.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatFileSize(file.size)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => removePending(file)}
                      disabled={isUploading}
                      aria-label={`Quitar ${file.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end">
                <Button size="sm" onClick={handleUpload} disabled={isUploading}>
                  {isUploading && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {isUploading
                    ? "Subiendo..."
                    : `Subir ${pendingFiles.length} documento${
                        pendingFiles.length === 1 ? "" : "s"
                      }`}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground text-center py-2">
          Esta cita está libre (sin paciente asignado), por lo que no se pueden
          adjuntar documentos.
        </p>
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          Documentos adjuntos{annexes.length > 0 && ` (${annexes.length})`}
        </p>

        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full rounded-md" />
            <Skeleton className="h-12 w-full rounded-md" />
          </div>
        ) : isError ? (
          <p className="text-sm text-destructive text-center py-4">
            {(error as Error)?.message ||
              "No se pudieron cargar los anexos de la cita."}
          </p>
        ) : annexes.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            Esta cita aún no tiene anexos.
          </p>
        ) : (
          <ul className="space-y-2">
            {annexes.map((annex) => (
              <li
                key={annex.id}
                className="flex items-center gap-2 rounded-md border p-2"
              >
                <AnnexFileIcon name={annex.name} />
                <div className="min-w-0 flex-1">
                  <a
                    href={annex.file}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={annex.name}
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {annex.name}
                  </a>
                  {/* userId null = lo subió el paciente (sin sesión) desde la teleconsulta */}
                  <p className="text-[10px] text-muted-foreground">
                    {annex.userId == null
                      ? "Subido por el paciente"
                      : "Subido por el equipo médico"}
                  </p>
                </div>
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="size-8"
                >
                  <a
                    href={annex.file}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir ${annex.name}`}
                    title="Abrir documento"
                  >
                    <ExternalLink />
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

// Anexos (documentos) de una cita: lista los adjuntos y permite subir nuevos. El estado
// local (archivos en espera) se reinicia al cambiar de cita para que un documento elegido
// para un paciente nunca se suba a la cita de otro.
const AppointmentAnnexesPanel = ({
  appointmentId,
  canUpload = true,
}: AppointmentAnnexesPanelProps) => (
  <AnnexesContent
    key={appointmentId}
    appointmentId={appointmentId}
    canUpload={canUpload}
  />
);

export default AppointmentAnnexesPanel;
