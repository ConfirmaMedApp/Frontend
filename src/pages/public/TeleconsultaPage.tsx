import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import DailyIframe, { type DailyCall } from "@daily-co/daily-js";
import {
  CheckCircle2,
  ChevronUp,
  ExternalLink,
  FileText,
  FolderOpen,
  Lock,
  Paperclip,
  Upload,
  Video,
  X,
} from "lucide-react";
import InlineNotice from "@/components/custom/InlineNotice";
import VitaLogo from "@/components/custom/VitaLogo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useAppointmentAnnexes,
  useUploadAppointmentAnnexes,
} from "@/hooks/useAppointmentsAnnexes";
import {
  ANNEX_ACCEPT,
  ANNEX_TYPES_HINT,
  prepareAnnexFile,
} from "@/config/appointmentAnnexes";
import { isApiError } from "@/utils/handleAxiosError";
import { cn } from "@/lib/utils";

const MAX_FILE_MB = 15;

// Lee y valida el enlace de la llamada que viaja en el fragmento (#join=...).
// Solo se embebe si es una URL https de un dominio *.daily.co, para que un enlace
// manipulado no pueda cargar un sitio arbitrario dentro del iframe.
const readJoinUrl = (): string | null => {
  const hash = window.location.hash;
  const marker = "#join=";
  if (!hash.startsWith(marker)) return null;

  try {
    const decoded = decodeURIComponent(hash.slice(marker.length));
    const url = new URL(decoded);
    const isDaily =
      url.protocol === "https:" &&
      (url.hostname === "daily.co" || url.hostname.endsWith(".daily.co"));
    return isDaily ? url.toString() : null;
  } catch {
    return null;
  }
};

// Videollamada embebida con el SDK de Daily (no un <iframe> plano) para poder saber si la
// llamada está activa. Avisa al padre vía onActiveChange: true solo mientras el paciente
// está dentro de la sala (joined-meeting). Si el enlace no sirve (sala inexistente, fuera
// de la ventana de la cita) nunca se llega a joined-meeting, así que queda en false.
const DailyVideoFrame = ({
  joinUrl,
  onActiveChange,
}: {
  joinUrl: string;
  onActiveChange: (active: boolean) => void;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let frame: DailyCall | null = null;
    let cancelled = false;

    const setup = async () => {
      // Daily solo admite una instancia por página. destroy() es asíncrono, así que hay que
      // ESPERAR a que se libere cualquier instancia previa (p. ej. por el doble montaje de
      // StrictMode en desarrollo) antes de crear la nueva, o lanza "Duplicate DailyIframe".
      try {
        await DailyIframe.getCallInstance()?.destroy();
      } catch {
        // instancia ya liberada
      }
      if (cancelled || !containerRef.current) return;

      frame = DailyIframe.createFrame(containerRef.current, {
        showLeaveButton: true,
        iframeStyle: {
          position: "absolute",
          inset: "0",
          width: "100%",
          height: "100%",
          border: "0",
        },
      });

      frame
        .on("joined-meeting", () => onActiveChange(true))
        .on("left-meeting", () => onActiveChange(false))
        .on("error", () => onActiveChange(false));

      try {
        await frame.join({ url: joinUrl });
      } catch {
        onActiveChange(false);
      }
    };

    void setup();

    return () => {
      cancelled = true;
      onActiveChange(false);
      void (frame ?? DailyIframe.getCallInstance())?.destroy();
    };
  }, [joinUrl, onActiveChange]);

  return <div ref={containerRef} className="absolute inset-0 h-full w-full" />;
};

// Panel lateral: el paciente adjunta documentos (exámenes, fórmulas, resultados) para
// la consulta. Usa el endpoint anónimo POST /appointments/{id}/annexes del backend.
// Solo se puede usar con la videollamada activa (disabled = true lo bloquea).
const AnnexUploader = ({
  appointmentId,
  disabled,
}: {
  appointmentId: number;
  disabled: boolean;
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadAppointmentAnnexes();

  const isLocked = disabled || upload.isPending;

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;

    const valid: File[] = [];
    const rejected: string[] = [];

    for (const file of Array.from(incoming)) {
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        rejected.push(`${file.name} (supera ${MAX_FILE_MB} MB)`);
        continue;
      }
      // Valida el tipo y corrige el Content-Type (p. ej. .docx que el navegador no reporta);
      // el backend valida por Content-Type, así que el archivo debe ir con el tipo correcto.
      const result = prepareAnnexFile(file);
      if ("error" in result) {
        rejected.push(`${file.name} (${result.error})`);
      } else {
        valid.push(result.file);
      }
    }

    if (rejected.length > 0) {
      toast.error(`No se pudieron agregar: ${rejected.join(", ")}`);
    }

    // Evitar duplicados por nombre+tamaño
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
      return [...prev, ...valid.filter((f) => !seen.has(`${f.name}:${f.size}`))];
    });

    // Permite volver a elegir el mismo archivo si se quitó
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeFile = (index: number) =>
    setFiles((prev) => prev.filter((_, i) => i !== index));

  const handleSend = () => {
    if (files.length === 0 || disabled) return;
    upload.mutate(
      { appointmentId, files },
      {
        onSuccess: () => {
          toast.success(
            files.length === 1
              ? "Documento enviado al profesional."
              : "Documentos enviados al profesional.",
          );
          setFiles([]);
        },
        onError: (error) => {
          toast.error(
            isApiError(error)
              ? error.message
              : "No se pudieron enviar los documentos. Intenta de nuevo.",
          );
        },
      },
    );
  };

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Paperclip className="size-4 text-primary" />
          Enviar documentos
        </h2>
        <p className="text-sm text-muted-foreground">
          Adjunta exámenes, fórmulas o resultados para que el profesional los
          vea durante la consulta.
        </p>
      </div>

      {/* Mientras la llamada no esté activa no se pueden enviar documentos */}
      {disabled && (
        <InlineNotice
          variant="info"
          title="Disponible durante la videollamada"
          icon={<Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
        >
          Únete a la videollamada para poder enviar documentos al profesional.
        </InlineNotice>
      )}

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ANNEX_ACCEPT}
        className="hidden"
        onChange={(e) => addFiles(e.target.files)}
      />

      <Button
        variant="outline"
        className="w-full"
        onClick={() => inputRef.current?.click()}
        disabled={isLocked}
      >
        <Upload className="mr-2 size-4" />
        Elegir archivos
      </Button>

      {files.length > 0 && (
        <ul className="max-h-40 space-y-2 overflow-y-auto">
          {files.map((file, index) => (
            <li
              key={`${file.name}:${file.size}:${index}`}
              className="flex items-center gap-2 rounded-md border p-2 text-sm"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate" title={file.name}>
                {file.name}
              </span>
              <button
                type="button"
                onClick={() => removeFile(index)}
                disabled={upload.isPending}
                className="text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                aria-label={`Quitar ${file.name}`}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <Button
          className="w-full"
          onClick={handleSend}
          disabled={isLocked || files.length === 0}
        >
          {upload.isPending ? (
            <>
              <Spinner className="mr-2 size-4" />
              Enviando…
            </>
          ) : (
            <>
              <CheckCircle2 className="mr-2 size-4" />
              Enviar {files.length > 0 ? `(${files.length})` : ""}
            </>
          )}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {ANNEX_TYPES_HINT} · hasta {MAX_FILE_MB} MB por archivo
        </p>
      </div>
    </Card>
  );
};

// Desde la perspectiva del paciente: userId null = lo subió él mismo desde la teleconsulta;
// cualquier otro valor = lo subió el equipo médico.
const uploaderLabel = (userId: number | null) =>
  userId == null ? "Enviado por ti" : "Enviado por tu profesional";

// Lista en vivo de los documentos de la cita (los del paciente y los del profesional).
// Se refresca sola (useAppointmentAnnexes hace polling), así el paciente ve "de una" lo que
// sube el equipo médico durante la consulta, y viceversa en el panel del doctor.
const SharedAnnexes = ({ appointmentId }: { appointmentId: number }) => {
  const { data, isLoading, isError } = useAppointmentAnnexes(appointmentId);
  const annexes = data?.items ?? [];

  return (
    <Card className="flex min-h-0 flex-col gap-3 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <FolderOpen className="size-4 text-primary" />
        Documentos de la consulta
        {annexes.length > 0 && (
          <span className="text-sm font-normal text-muted-foreground">
            ({annexes.length})
          </span>
        )}
      </h2>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando documentos…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">
          No se pudieron cargar los documentos.
        </p>
      ) : annexes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aún no hay documentos. Los que tú o tu profesional envíen aparecerán
          aquí.
        </p>
      ) : (
        <ul className="space-y-2 overflow-y-auto">
          {annexes.map((annex) => (
            <li
              key={annex.id}
              className="flex items-center gap-2 rounded-md border p-2 text-sm"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <a
                  href={annex.file}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={annex.name}
                  className="block truncate font-medium hover:underline"
                >
                  {annex.name}
                </a>
                <p className="text-[10px] text-muted-foreground">
                  {uploaderLabel(annex.userId)}
                </p>
              </div>
              <Button asChild variant="ghost" size="icon" className="size-8">
                <a
                  href={annex.file}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Abrir ${annex.name}`}
                  title="Abrir documento"
                >
                  <ExternalLink className="size-4" />
                </a>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};

// Panel de documentos para móvil. En pantallas pequeñas el video ocupa el área principal y
// los documentos viven en una hoja inferior (bottom sheet) que el paciente abre cuando los
// necesita, sin perder de vista la videollamada. Dentro, un segmentado separa "Enviar" (subir
// documentos) de "Recibidos" (los documentos de la consulta). El escritorio no usa esto: allí
// los documentos van en la columna lateral. Comparte el mismo useAppointmentAnnexes que la
// lista (misma queryKey), así que el contador no agrega peticiones.
const MobileDocs = ({
  appointmentId,
  isCallActive,
}: {
  appointmentId: number;
  isCallActive: boolean;
}) => {
  const { data } = useAppointmentAnnexes(appointmentId);
  const receivedCount = data?.items.length ?? 0;

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button variant="outline" className="w-full justify-between">
          <span className="flex items-center gap-2">
            <Paperclip className="size-4 text-primary" />
            Documentos de la consulta
            {receivedCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                {receivedCount}
              </span>
            )}
          </span>
          <ChevronUp className="size-4 text-muted-foreground" />
        </Button>
      </DrawerTrigger>

      <DrawerContent className="max-h-[88vh]">
        <DrawerHeader className="pb-2 text-left">
          <DrawerTitle>Documentos</DrawerTitle>
        </DrawerHeader>

        <Tabs
          defaultValue="enviar"
          className="flex min-h-0 flex-1 flex-col px-4 pb-6"
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            <TabsTrigger value="enviar" className="border-2 border-transparent">
              Enviar
            </TabsTrigger>
            <TabsTrigger
              value="recibidos"
              className="border-2 border-transparent"
            >
              Recibidos{receivedCount > 0 ? ` (${receivedCount})` : ""}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="enviar" className="min-h-0 flex-1 overflow-y-auto">
            <AnnexUploader
              appointmentId={appointmentId}
              disabled={!isCallActive}
            />
          </TabsContent>

          <TabsContent
            value="recibidos"
            className="min-h-0 flex-1 overflow-y-auto"
          >
            <SharedAnnexes appointmentId={appointmentId} />
          </TabsContent>
        </Tabs>
      </DrawerContent>
    </Drawer>
  );
};

// Página pública de la teleconsulta del paciente. Llega desde el enlace del correo
// (sin sesión): embebe la videollamada de Daily y, al lado, permite adjuntar documentos
// para la cita (solo con la llamada activa) y ver en vivo los documentos de la consulta.
const TeleconsultaPage = () => {
  const { appointmentId: rawId } = useParams();
  const appointmentId = Number(rawId);

  // El join de Daily se lee una sola vez al montar (viene en el fragmento de la URL)
  const joinUrl = useMemo(() => readJoinUrl(), []);

  // true solo mientras el paciente está dentro de la llamada; habilita el envío de anexos
  const [isCallActive, setIsCallActive] = useState(false);

  const isValid =
    Number.isInteger(appointmentId) && appointmentId > 0 && !!joinUrl;

  if (!isValid) {
    return (
      <div className="grid h-dvh w-full place-items-center bg-background p-4">
        <Card className="w-full max-w-md space-y-4 p-6 text-center">
          <VitaLogo
            variant="full"
            className="mx-auto w-40 rounded-lg bg-brand-ice"
          />
          <InlineNotice variant="warning" title="Enlace no válido">
            Este enlace de videollamada no es válido o está incompleto. Abre el
            enlace tal como aparece en el correo de tu cita, o solicita que te lo
            reenvíen.
          </InlineNotice>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col bg-background">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <VitaLogo variant="full" className="w-32 rounded-md bg-brand-ice" />
        <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Video className="size-4 text-primary" />
          Tu teleconsulta
        </span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div className={cn("grid min-h-0 flex-1 gap-4", "lg:grid-cols-[1fr_360px]")}>
          {/* Videollamada embebida (SDK de Daily) */}
          <div className="relative min-h-[40dvh] overflow-hidden rounded-xl border bg-black lg:min-h-0">
            <DailyVideoFrame
              joinUrl={joinUrl!}
              onActiveChange={setIsCallActive}
            />
          </div>

          {/* Escritorio: columna lateral con subir documentos (bloqueado si la llamada
              no está activa) y la lista en vivo de los documentos. En móvil se oculta;
              ahí los documentos viven en la hoja inferior (MobileDocs). */}
          <div className="hidden min-h-0 flex-col gap-4 overflow-y-auto lg:flex">
            <AnnexUploader
              appointmentId={appointmentId}
              disabled={!isCallActive}
            />
            <SharedAnnexes appointmentId={appointmentId} />
          </div>
        </div>

        {/* Móvil: el video ocupa el área principal y los documentos se abren en una hoja
            inferior, para no perder de vista la videollamada. Oculto en escritorio. */}
        <div className="lg:hidden">
          <MobileDocs appointmentId={appointmentId} isCallActive={isCallActive} />
        </div>
      </div>
    </div>
  );
};

export default TeleconsultaPage;
