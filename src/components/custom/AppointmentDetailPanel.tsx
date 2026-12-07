import { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ChevronDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import AppointmentAnnexesPanel from "@/components/custom/AppointmentAnnexesPanel";
import AppointmentHistoryTimeline from "@/components/custom/AppointmentHistoryTimeline";
import AppointmentStateBadge from "@/components/custom/AppointmentStateBadge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { hasPatient } from "@/config/appointmentStates";
import {
  useAppointmentNotes,
  useCreateAppointmentNote,
} from "@/hooks/useAppointmentsNotes";
import useAuth from "@/hooks/useAuth";
import type { Appointment } from "@/interfaces/appointmentsInterface";
import type { AppointmentNote } from "@/interfaces/appointmentsNotesInterface";
import { cn } from "@/lib/utils";

// "card": panel lateral de escritorio. "sheet": contenido de la hoja inferior de móvil,
// con la información de la cita más legible y controles más grandes para el dedo.
type PanelVariant = "card" | "sheet";

interface AppointmentDetailPanelProps {
  appointment: Appointment;
  variant?: PanelVariant;
  // Reduce la información de la cita a una línea (expandible) para dejar más espacio a las
  // pestañas. Se usa durante una videollamada, cuando el panel compite con el video.
  compact?: boolean;
}

interface VariantProps {
  appointment: Appointment;
  variant: PanelVariant;
}

const AppointmentInfo = ({ appointment, variant }: VariantProps) => {
  const doctorName = `${appointment.doctor.name} ${appointment.doctor.lastName}`;
  const patientName = appointment.patient
    ? `${appointment.patient.name} ${appointment.patient.lastname}`
    : null;

  if (variant === "sheet") {
    return (
      <div className="mx-4 space-y-3 rounded-lg bg-muted/50 p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-tight">
              {appointment.startHour} - {appointment.endHour}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {appointment.dateAppointment} · {appointment.duration.interval}
            </p>
          </div>
          <AppointmentStateBadge
            appointment={appointment}
            className="shrink-0"
          />
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Doctor</dt>
          <dd className="min-w-0 break-words font-medium">{doctorName}</dd>
          <dt className="text-muted-foreground">Especialidad</dt>
          <dd className="min-w-0 break-words font-medium">
            {appointment.speciality.name}
          </dd>
          <dt className="text-muted-foreground">Paciente</dt>
          <dd
            className={cn(
              "min-w-0 break-words font-medium",
              !patientName && "font-normal text-muted-foreground",
            )}
          >
            {patientName ?? "Sin paciente asignado"}
          </dd>
        </dl>
      </div>
    );
  }

  return (
    <div className="border-t mt-3 px-4 pt-3 grid grid-cols-2 gap-2 text-xs">
      <div>
        <span className="text-muted-foreground">Fecha:</span>{" "}
        {appointment.dateAppointment}
      </div>
      <div>
        <span className="text-muted-foreground">Hora:</span>{" "}
        {appointment.startHour} - {appointment.endHour}
      </div>
      <div>
        <span className="text-muted-foreground">Duración:</span>{" "}
        {appointment.duration.interval}
      </div>
      <div>
        <span className="text-muted-foreground">Especialidad:</span>{" "}
        {appointment.speciality.name}
      </div>
      <div className="col-span-2">
        <span className="text-muted-foreground">Doctor:</span> {doctorName}
      </div>
      <div className="col-span-2">
        <span className="text-muted-foreground">Paciente:</span>{" "}
        {patientName ?? "-"}
      </div>
      <div className="col-span-2">
        <span className="text-muted-foreground">Estado:</span>{" "}
        <AppointmentStateBadge appointment={appointment} size="sm" />
      </div>
    </div>
  );
};

// Resumen de una línea de la cita; al tocarlo se despliega la información completa
const InfoSummary = ({
  appointment,
  variant,
  expanded,
  onToggle,
}: VariantProps & { expanded: boolean; onToggle: () => void }) => {
  const doctorName = `${appointment.doctor.name} ${appointment.doctor.lastName}`;
  const patientName = appointment.patient
    ? `${appointment.patient.name} ${appointment.patient.lastname}`
    : "Sin paciente asignado";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={
        expanded ? "Ocultar información de la cita" : "Ver información de la cita"
      }
      className={cn(
        "mx-4 flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-left transition-colors hover:bg-muted",
        variant === "card" && "mt-3",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {appointment.startHour} - {appointment.endHour} · {patientName}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {doctorName} · {appointment.speciality.name}
        </span>
      </span>
      <AppointmentStateBadge
        appointment={appointment}
        size="sm"
        className="shrink-0"
      />
      <ChevronDown
        className={cn(
          "size-4 shrink-0 text-muted-foreground transition-transform",
          expanded && "rotate-180",
        )}
      />
    </button>
  );
};

// Caja para escribir una nueva nota. Su borrador vive aquí y el panel la monta con
// `key={appointment.id}`, así que cambiar de cita siempre arranca con la caja vacía.
const NoteComposer = ({ appointment, variant }: VariantProps) => {
  const [newNote, setNewNote] = useState("");
  const { getInfoUser } = useAuth();
  const createNoteMutation = useCreateAppointmentNote();

  if (!hasPatient(appointment)) {
    return (
      <p className="text-xs text-muted-foreground text-center py-2">
        Esta cita está libre (sin paciente asignado), por lo que no se pueden
        agregar notas.
      </p>
    );
  }

  const handleAddNote = async () => {
    const note = newNote.trim();
    if (!note) return;

    try {
      await createNoteMutation.mutateAsync({
        note,
        appointmentId: appointment.id,
        userId: getInfoUser()?.id || 0,
      });
      toast.success("Nota agregada correctamente");
      setNewNote("");
    } catch {
      toast.error("Error al agregar la nota");
    }
  };

  const isSheet = variant === "sheet";

  return (
    <>
      <Textarea
        placeholder="Escribe una nota sobre esta cita..."
        value={newNote}
        onChange={(e) => setNewNote(e.target.value)}
        disabled={createNoteMutation.isPending}
        // En móvil 16px evita que iOS haga zoom al enfocar el campo
        className={cn("min-h-[70px]", isSheet && "text-base")}
      />
      <div className="flex justify-end">
        <Button
          size={isSheet ? "default" : "sm"}
          className={cn(isSheet && "w-full")}
          onClick={handleAddNote}
          disabled={!newNote.trim() || createNoteMutation.isPending}
        >
          {createNoteMutation.isPending && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M8.98899 5.30778C10.169 2.90545 12.6404 1.25 15.5 1.25C19.5041 1.25 22.75 4.49594 22.75 8.5C22.75 9.57209 22.5168 10.5918 22.0977 11.5093C21.9883 11.7488 21.967 11.975 22.0156 12.1568L22.143 12.6328C22.5507 14.1566 21.1566 15.5507 19.6328 15.143L19.1568 15.0156C19.0215 14.9794 18.8616 14.982 18.6899 15.0307C18.1798 19.3775 14.4838 22.75 10 22.75C8.65003 22.75 7.36949 22.4438 6.2259 21.8963C5.99951 21.7879 5.7766 21.7659 5.59324 21.815L4.3672 22.143C2.84337 22.5507 1.44927 21.1566 1.857 19.6328L2.18504 18.4068C2.2341 18.2234 2.21211 18.0005 2.10373 17.7741C1.55623 16.6305 1.25 15.35 1.25 14C1.25 9.50945 4.63273 5.80897 8.98899 5.30778ZM10.735 5.28043C15.0598 5.64011 18.4914 9.14511 18.736 13.5016C18.9986 13.4766 19.2714 13.4935 19.5445 13.5666L20.0205 13.694C20.4293 13.8034 20.8034 13.4293 20.694 13.0205L20.5666 12.5445C20.4095 11.9571 20.5119 11.3708 20.7333 10.8861C21.0649 10.1602 21.25 9.35275 21.25 8.5C21.25 5.32436 18.6756 2.75 15.5 2.75C13.5181 2.75 11.7692 3.75284 10.735 5.28043ZM10 6.75C5.99594 6.75 2.75 9.99594 2.75 14C2.75 15.121 3.00392 16.1807 3.45667 17.1264C3.69207 17.6181 3.79079 18.2087 3.63407 18.7945L3.30602 20.0205C3.19664 20.4293 3.57066 20.8034 3.97949 20.694L5.20553 20.3659C5.79126 20.2092 6.38191 20.3079 6.87362 20.5433C7.81932 20.9961 8.87896 21.25 10 21.25C14.0041 21.25 17.25 18.0041 17.25 14C17.25 9.99594 14.0041 6.75 10 6.75Z"
              fill="currentColor"
            />
            <path
              d="M7.5 14C7.5 14.5523 7.05228 15 6.5 15C5.94772 15 5.5 14.5523 5.5 14C5.5 13.4477 5.94772 13 6.5 13C7.05228 13 7.5 13.4477 7.5 14Z"
              fill="currentColor"
            />
            <path
              d="M11 14C11 14.5523 10.5523 15 10 15C9.44772 15 9 14.5523 9 14C9 13.4477 9.44772 13 10 13C10.5523 13 11 13.4477 11 14Z"
              fill="currentColor"
            />
            <path
              d="M14.5 14C14.5 14.5523 14.0523 15 13.5 15C12.9477 15 12.5 14.5523 12.5 14C12.5 13.4477 12.9477 13 13.5 13C14.0523 13 14.5 13.4477 14.5 14Z"
              fill="currentColor"
            />
          </svg>
          Agregar nota
        </Button>
      </div>
    </>
  );
};

// Información de la cita con sus pestañas de notas, anexos e historial de estados.
// Lo usa la página de agendas dentro de un Card (escritorio) o de una hoja inferior (móvil).
const AppointmentDetailPanel = ({
  appointment,
  variant = "card",
  compact = false,
}: AppointmentDetailPanelProps) => {
  const isSheet = variant === "sheet";
  const [infoExpanded, setInfoExpanded] = useState(false);
  const { data: notesData, isLoading: isLoadingNotes } = useAppointmentNotes(
    appointment.id,
  );

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        isSheet ? "gap-3 pt-3" : compact ? "gap-3" : "gap-4",
      )}
    >
      {compact && (
        <InfoSummary
          appointment={appointment}
          variant={variant}
          expanded={infoExpanded}
          onToggle={() => setInfoExpanded((prev) => !prev)}
        />
      )}
      {(!compact || infoExpanded) && (
        <AppointmentInfo appointment={appointment} variant={variant} />
      )}

      <Tabs defaultValue="notes" className="flex min-h-0 flex-1 flex-col">
        <div className={cn("px-4", !isSheet && "border-t mt-3 pt-3")}>
          <TabsList className={cn("space-x-2", isSheet && "w-full")}>
            <TabsTrigger value="notes" className={cn(isSheet && "flex-1")}>
              Notas
            </TabsTrigger>
            <TabsTrigger value="annexes" className={cn(isSheet && "flex-1")}>
              Anexos
            </TabsTrigger>
            <TabsTrigger value="states" className={cn(isSheet && "flex-1")}>
              Estados
            </TabsTrigger>
          </TabsList>
        </div>

        {/* forceMount: la pestaña sigue montada al cambiar de pestaña, así no se pierde la nota
            que se estaba escribiendo */}
        <TabsContent
          value="notes"
          forceMount
          className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pt-3">
            {isLoadingNotes ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Cargando notas...
              </p>
            ) : notesData?.items?.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No hay notas registradas para esta cita.
              </p>
            ) : (
              notesData?.items?.map((note: AppointmentNote) => (
                <div
                  key={note.id}
                  className="flex gap-2 rounded-md border p-2"
                >
                  <Avatar className="size-8">
                    <AvatarImage src={note.user.avatarUrl ?? undefined} />
                    <AvatarFallback>
                      {note.user.name?.charAt(0) || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium">
                        {note.user.name} {note.user.lastname}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {format(new Date(note.createdAt), "d MMM, HH:mm", {
                          locale: es,
                        })}
                      </span>
                    </div>
                    <p className="text-sm break-words">{note.note}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            className={cn(
              "border-t mt-3 px-4 pt-3 space-y-2",
              isSheet && "pb-4",
            )}
          >
            <NoteComposer
              key={appointment.id}
              appointment={appointment}
              variant={variant}
            />
          </div>
        </TabsContent>

        <TabsContent
          value="annexes"
          className={cn(
            "mt-0 px-4 pt-3 flex-1 min-h-0 overflow-y-auto",
            isSheet && "pb-4",
          )}
        >
          <AppointmentAnnexesPanel
            appointmentId={appointment.id}
            canUpload={hasPatient(appointment)}
          />
        </TabsContent>

        <TabsContent
          value="states"
          className={cn(
            "mt-0 px-4 pt-3 flex-1 min-h-0 overflow-y-auto",
            isSheet && "pb-4",
          )}
        >
          <AppointmentHistoryTimeline appointmentId={appointment.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AppointmentDetailPanel;
