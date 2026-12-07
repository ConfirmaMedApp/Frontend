import AppointmentDetailPanel from "@/components/custom/AppointmentDetailPanel";
import AppointmentStateBadge from "@/components/custom/AppointmentStateBadge";
import AppointmentPaymentDialog from "@/components/modals/AppointmentPaymentDialog";
import AppointmentStateActionDialog from "@/components/modals/AppointmentStateActionDialog";
import RescheduleAppointmentDialog from "@/components/modals/RescheduleAppointmentDialog";
import Container from "@/components/partials/Container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  APPOINTMENT_STATE_ACTION_TEXTS,
  APPOINTMENT_STATE_ORDER,
  APPOINTMENT_STATES,
  canAssign,
  canCancel,
  canJoinVideoCall,
  canManagePayment,
  canMarkNoShow,
  canReschedule,
  getVideoCallBlockedReason,
  type AppointmentStateAction,
} from "@/config/appointmentStates";
import {
  useAppointments,
  useAssignAppointment,
  useCancelAppointment,
  useGetDaysForYearAndMonth,
  useMarkAppointmentNoShow,
  useRescheduleAppointment,
} from "@/hooks/useAppointments";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePatients } from "@/hooks/usePatients";
import {
  useSpecialities,
  useDoctorsBySpeciality,
} from "@/hooks/useSpecialities";
import { useVideoCallStore } from "@/stores/videoCallStore";
import type {
  Appointment,
  AppointmentStateCode,
  DaysAppointments,
} from "@/interfaces/appointmentsInterface";
import type { Doctor } from "@/interfaces/doctorsInterface";
import type { Patient } from "@/interfaces/patientsInterface";
import type { Speciality } from "@/interfaces/specialitiesInterface";
import { cn } from "@/lib/utils";
import { notifyAppointmentError } from "@/utils/appointmentErrors";
import { isApiError } from "@/utils/handleAxiosError";
import {
  BrushCleaning,
  CalendarClockIcon,
  ChevronLeft,
  ChevronRight,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  FilterX,
  FunnelPlus,
  History,
  MoreHorizontal,
  NotebookPen,
  RefreshCw,
  Stethoscope,
  User,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

const ShedulesPage = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0",
    )}-${String(now.getDate()).padStart(2, "0")}`;
  });

  // Estados para filtros
  const [specialityId, setSpecialityId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [stateFilter, setStateFilter] = useState<AppointmentStateCode | null>(
    null,
  );
  // Texto buscado en los selects de especialidad y doctor (se envía al endpoint)
  const [specialitySearch, setSpecialitySearch] = useState("");
  const [doctorSearch, setDoctorSearch] = useState("");

  // Estados para paginación
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 25;
  const offset = (currentPage - 1) * itemsPerPage;

  // Estados para el modal de asignación
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [patientSearch, setPatientSearch] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  // Estados para el panel de historial de notas
  const [selectedNotesAppointment, setSelectedNotesAppointment] =
    useState<Appointment | null>(null);
  // En móvil el detalle de la cita se abre en una hoja inferior en vez del panel lateral
  const isMobile = useIsMobile();
  const [isDetailSheetOpen, setIsDetailSheetOpen] = useState(false);

  // Acción de estado (cancelar / marcar no asistió) pendiente de confirmación.
  // `open` se maneja aparte de la acción para que el diálogo conserve sus textos
  // durante la animación de cierre.
  const [stateAction, setStateAction] = useState<{
    type: AppointmentStateAction;
    appointment: Appointment;
    open: boolean;
  } | null>(null);

  // Cita asignada pendiente de reagendar. `open` se maneja aparte por la misma razón
  // que en `stateAction`: el diálogo conserva su contenido durante la animación de cierre.
  const [rescheduleAction, setRescheduleAction] = useState<{
    appointment: Appointment;
    open: boolean;
  } | null>(null);

  // Cita cuyo pago se está gestionando (enlace de pago de Wompi). `open` se maneja aparte
  // por la misma razón: el diálogo conserva su contenido durante la animación de cierre.
  const [paymentAction, setPaymentAction] = useState<{
    appointment: Appointment;
    open: boolean;
  } | null>(null);

  // Videollamada activa (estado global, sobrevive a la navegación entre páginas)
  const activeCallAppointment = useVideoCallStore((state) => state.appointment);
  const isCallMinimized = useVideoCallStore((state) => state.isMinimized);
  const startCall = useVideoCallStore((state) => state.startCall);
  const registerSlot = useVideoCallStore((state) => state.registerSlot);

  const slotRefCallback = useCallback(
    (node: HTMLDivElement | null) => {
      registerSlot(node);
    },
    [registerSlot],
  );

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1; // getMonth() retorna 0-11

  // Hooks
  const {
    data: daysData,
    isLoading: isLoadingDays,
    refetch: refetchDays,
  } = useGetDaysForYearAndMonth(year, month);

  const {
    data: appointmentsData,
    isLoading: isLoadingAppointments,
    refetch: refetchAppointments,
  } = useAppointments({
    dateSelected: selectedDate || "",
    specialityId,
    doctorId,
    state: stateFilter,
    limit: itemsPerPage,
    offset,
  });

  const { data: specialitiesData, isFetching: fetchingSpecialities } =
    useSpecialities({
      limit: null,
      offset: null,
      search: specialitySearch || null,
    });

  const { data: doctorsData, isFetching: fetchingDoctors } =
    useDoctorsBySpeciality(specialityId || 0, doctorSearch || null);

  const { data: patientsData, isLoading: isLoadingPatients } = usePatients({
    limit: 10,
    offset: null,
    search: patientSearch || null,
    status: null,
  });

  const assignAppointmentMutation = useAssignAppointment();
  const cancelMutation = useCancelAppointment();
  const noShowMutation = useMarkAppointmentNoShow();
  const rescheduleMutation = useRescheduleAppointment();

  // Si aterrizamos en esta página con una videollamada ya activa (ej. al
  // expandir desde la burbuja flotante), sincronizamos el panel de notas
  // con la cita de esa llamada.
  useEffect(() => {
    if (activeCallAppointment) {
      setSelectedNotesAppointment(activeCallAppointment);
    }
  }, [activeCallAppointment]);

  // Extraer los items de la respuesta de la API
  const appointments = appointmentsData?.items || [];
  const canGoNext = appointments.length === itemsPerPage;

  // `selectedNotesAppointment` es una copia guardada en estado local y no se
  // actualiza cuando el listado se refresca. Se toma la versión vigente del
  // listado para que el badge y los permisos cambien solos cuando el scheduler
  // mueve la cita.
  const currentNotesAppointment =
    appointments.find((a: Appointment) => a.id === selectedNotesAppointment?.id) ??
    selectedNotesAppointment;

  // Función para obtener los días del mes
  const getDaysInMonth = () => {
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay(); // 0 = Domingo

    return { daysInMonth, startingDayOfWeek };
  };

  // Función para obtener el color del día
  const getDayColor = (day: number) => {
    const dateString = `${year}-${String(month).padStart(2, "0")}-${String(
      day,
    ).padStart(2, "0")}`;
    const dayData: DaysAppointments = daysData?.items?.find(
      (d: DaysAppointments) => d.calendarDate === dateString,
    );

    if (!dayData) return "bg-muted";

    return dayData.statusDay.toLowerCase() === "sin_citas"
      ? ""
      : dayData.statusDay.toLowerCase() === "ocupada"
        ? "bg-destructive"
        : "bg-success/50";
  };

  // Función para verificar si es el día seleccionado
  const isSelectedDay = (day: number) => {
    const dateString = `${year}-${String(month).padStart(2, "0")}-${String(
      day,
    ).padStart(2, "0")}`;
    return selectedDate === dateString;
  };

  // Función para seleccionar un día
  const handleDayClick = (day: number) => {
    const dateString = `${year}-${String(month).padStart(2, "0")}-${String(
      day,
    ).padStart(2, "0")}`;
    setSelectedDate(dateString);
  };

  // Navegar al mes anterior
  const previousMonth = () => {
    setCurrentDate(new Date(year, month - 2, 1));
  };

  // Navegar al mes siguiente
  const nextMonth = () => {
    setCurrentDate(new Date(year, month, 1));
  };

  // Refrescar los datos de la página
  const handleRefresh = () => {
    refetchAppointments();
    refetchDays();
    toast.success("Datos actualizados");
  };

  // Limpiar filtros
  const clearFilters = () => {
    setSpecialityId(null);
    setDoctorId(null);
    setStateFilter(null);
    setCurrentPage(1);
  };

  // Paginación
  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    setCurrentPage(currentPage + 1);
  };

  // Funciones para el modal de asignación
  const handleOpenAssignModal = (appointment: Appointment) => {
    setSelectedAppointment(appointment);
    setIsAssignModalOpen(true);
    setPatientSearch("");
    setSelectedPatient(null);
  };

  const handleCloseAssignModal = () => {
    setIsAssignModalOpen(false);
    setSelectedAppointment(null);
    setPatientSearch("");
    setSelectedPatient(null);
  };

  // Funciones para el panel de historial de notas
  const handleRowClick = (appointment: Appointment) => {
    setSelectedNotesAppointment(appointment);
    if (isMobile) setIsDetailSheetOpen(true);
  };

  const handleCloseNotesPanel = () => {
    setSelectedNotesAppointment(null);
    setIsDetailSheetOpen(false);
  };

  // En móvil, abre el detalle de la cita de la videollamada en curso
  const handleOpenCallDetails = () => {
    if (!activeCallAppointment) return;
    setSelectedNotesAppointment(activeCallAppointment);
    setIsDetailSheetOpen(true);
  };

  // Funciones para la videollamada
  const handleOpenVideoCall = (appointment: Appointment) => {
    if (activeCallAppointment && activeCallAppointment.id !== appointment.id) {
      toast.error("Ya hay una videollamada en curso");
      return;
    }

    // La decisión se basa en el estado de la cita (ver appointmentStates.ts)
    if (!canJoinVideoCall(appointment)) {
      toast.error(
        `No se puede ingresar. ${getVideoCallBlockedReason(appointment)}`,
      );
      return;
    }

    startCall(appointment);
    setSelectedNotesAppointment(appointment);
  };

  const handleAssignAppointment = async () => {
    if (!selectedAppointment || !selectedPatient) {
      toast.error("Debe seleccionar un paciente");
      return;
    }

    try {
      await assignAppointmentMutation.mutateAsync({
        appointmentId: selectedAppointment.id,
        patientId: selectedPatient.id,
      });
      toast.success("Cita asignada exitosamente");
      handleCloseAssignModal();
    } catch (error) {
      notifyAppointmentError(error, "Error al asignar la cita");
      // 409/404: la cita ya no se puede asignar (la tomó otro usuario o no
      // existe). El listado ya se refrescó, así que se cierra el modal.
      if (
        isApiError(error) &&
        (error.status === 409 || error.status === 404)
      ) {
        handleCloseAssignModal();
      }
    }
  };

  // Funciones para las acciones de estado (cancelar / marcar no asistió)
  const handleOpenStateAction = (
    type: AppointmentStateAction,
    appointment: Appointment,
  ) => {
    setStateAction({ type, appointment, open: true });
  };

  const handleCloseStateAction = () => {
    setStateAction((prev) => (prev ? { ...prev, open: false } : null));
  };

  const handleConfirmStateAction = async (note?: string) => {
    if (!stateAction) return;
    const { type, appointment } = stateAction;

    try {
      if (type === "cancel") {
        await cancelMutation.mutateAsync({
          appointmentId: appointment.id,
          note,
        });
      } else {
        await noShowMutation.mutateAsync({
          appointmentId: appointment.id,
          note,
        });
      }
      toast.success(APPOINTMENT_STATE_ACTION_TEXTS[type].successMessage);
    } catch (error) {
      notifyAppointmentError(error, "No se pudo actualizar la cita");
    } finally {
      handleCloseStateAction();
    }
  };

  // Funciones para reagendar una cita asignada a otro cupo libre
  const handleOpenReschedule = (appointment: Appointment) => {
    setRescheduleAction({ appointment, open: true });
  };

  const handleCloseReschedule = () => {
    setRescheduleAction((prev) => (prev ? { ...prev, open: false } : null));
  };

  const handleConfirmReschedule = async (
    newAppointmentId: number,
    note?: string,
  ) => {
    if (!rescheduleAction) return;

    try {
      await rescheduleMutation.mutateAsync({
        oldAppointmentId: rescheduleAction.appointment.id,
        newAppointmentId,
        note,
      });
      toast.success("Cita reagendada exitosamente");
      handleCloseReschedule();
    } catch (error) {
      notifyAppointmentError(error, "No se pudo reagendar la cita");
      // 409/404: la cita de origen cambió de estado, el cupo nuevo ya no está libre
      // o alguna de las dos no existe. El listado ya se refrescó, así que se cierra
      // el diálogo. Con 400 (validaciones) se deja abierto para elegir otro cupo.
      if (
        isApiError(error) &&
        (error.status === 409 || error.status === 404)
      ) {
        handleCloseReschedule();
      }
    }
  };

  // Funciones para el diálogo de pago de la cita
  const handleOpenPayment = (appointment: Appointment) => {
    setPaymentAction({ appointment, open: true });
  };

  const handleClosePayment = () => {
    setPaymentAction((prev) => (prev ? { ...prev, open: false } : null));
  };

  const { daysInMonth, startingDayOfWeek } = getDaysInMonth();
  const monthNames = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
  ];
  const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

  // Videollamada embebida en la página: el panel de detalle comparte pantalla con el video,
  // así que se vuelve más alto y muestra la información de la cita resumida
  const isCallEmbedded = !!activeCallAppointment && !isCallMinimized;

  // Botones de acción de una cita (asignar, videollamada y más acciones). Los usan la fila de la
  // tabla (escritorio) y la tarjeta (móvil). Es una función y no un componente para que el menú
  // abierto no se reinicie en cada render de la página.
  const renderAppointmentActions = (
    appointment: Appointment,
    fullWidth = false,
  ) => {
    // Validar si la cita es anterior a la fecha y hora actual
    // (solo se usa para bloquear "Asignar")
    const appointmentDateTime = new Date(
      `${appointment.dateAppointment}T${appointment.startHour}`,
    );
    const isPastAppointment = appointmentDateTime < new Date();

    // El resto de acciones depende del estado de la cita
    // (ver la matriz en appointmentStates.ts)
    const assignDisabled = !canAssign(appointment) || isPastAppointment;

    const isOtherCallActive =
      !!activeCallAppointment && activeCallAppointment.id !== appointment.id;
    const videoDisabled = !canJoinVideoCall(appointment) || isOtherCallActive;
    const videoTitle = isOtherCallActive
      ? "Ya hay una videollamada en curso"
      : (getVideoCallBlockedReason(appointment) ?? undefined);

    return (
      <div className={cn("flex items-center gap-2", fullWidth && "w-full")}>
        <Button
          size="sm"
          variant="outline"
          className={cn(fullWidth && "h-10 flex-1")}
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.stopPropagation();
            handleOpenAssignModal(appointment);
          }}
          disabled={assignDisabled}
        >
          <UserPlus className="h-4 w-4 mr-1" />
          Asignar
        </Button>
        <Button
          size="sm"
          variant="outline"
          className={cn(fullWidth && "h-10 flex-1")}
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.stopPropagation();
            handleOpenVideoCall(appointment);
          }}
          disabled={videoDisabled}
          title={videoTitle}
        >
          <Video className="h-4 w-4 mr-1" />
          Videollamada
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            asChild
            onClick={(e: React.MouseEvent<HTMLButtonElement>) =>
              e.stopPropagation()
            }
          >
            <Button
              size="sm"
              variant={fullWidth ? "outline" : "ghost"}
              className={cn(fullWidth && "size-10")}
              aria-label="Más acciones"
              disabled={
                !canManagePayment(appointment) &&
                !canReschedule(appointment) &&
                !canCancel(appointment) &&
                !canMarkNoShow(appointment)
              }
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onClick={(e: React.MouseEvent<HTMLDivElement>) =>
              e.stopPropagation()
            }
          >
            <DropdownMenuItem
              disabled={!canManagePayment(appointment)}
              onSelect={() => handleOpenPayment(appointment)}
            >
              Pago de la cita
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canReschedule(appointment)}
              onSelect={() => handleOpenReschedule(appointment)}
            >
              Reagendar cita
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canCancel(appointment)}
              onSelect={() => handleOpenStateAction("cancel", appointment)}
            >
              Cancelar cita
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canMarkNoShow(appointment)}
              onSelect={() => handleOpenStateAction("no-show", appointment)}
            >
              Marcar no asistió
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  // Tarjeta de una cita para móvil. El área de información abre el detalle y las acciones van
  // en una fila aparte, para no activar una acción por error al querer abrir la cita.
  const renderAppointmentCard = (appointment: Appointment) => {
    const isSelected = selectedNotesAppointment?.id === appointment.id;
    const patientName = appointment.patient
      ? `${appointment.patient.name} ${appointment.patient.lastname}`
      : null;

    return (
      <div
        key={appointment.id}
        className={cn(
          "overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm",
          isSelected && "border-primary ring-1 ring-primary",
        )}
      >
        <button
          type="button"
          onClick={() => handleRowClick(appointment)}
          className="flex w-full flex-col gap-3 p-3 text-left transition-colors active:bg-muted"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-base font-semibold leading-tight">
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

          <div className="space-y-1.5 text-sm">
            <div className="flex items-start gap-2">
              <Stethoscope className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="break-words font-medium leading-tight">
                  {appointment.doctor.name} {appointment.doctor.lastName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {appointment.speciality.name}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <User className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <p
                className={cn(
                  "min-w-0 break-words",
                  !patientName && "text-muted-foreground",
                )}
              >
                {patientName ?? "Sin paciente asignado"}
              </p>
            </div>
          </div>
        </button>

        <div className="border-t bg-muted/30 p-2">
          {renderAppointmentActions(appointment, true)}
        </div>
      </div>
    );
  };

  // Paginación: la comparten la tabla (escritorio) y la lista de tarjetas (móvil)
  const pagination = (
    <>
      <div className="text-sm text-muted-foreground">Página {currentPage}</div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handlePreviousPage}
          disabled={currentPage === 1}
          aria-label="Página anterior"
        >
          <ChevronsLeftIcon />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleNextPage}
          disabled={!canGoNext}
          aria-label="Página siguiente"
        >
          <ChevronsRightIcon />
        </Button>
      </div>
    </>
  );

  return (
    <Container
      titleModule="Agendas programadas"
      description="Gestione las agendas programadas desde este módulo."
      showButtons={false}
      icon={<CalendarClockIcon />}
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Card className="py-3 flex-1 min-w-0">
            <Sheet>
              <SheetTrigger asChild>
                <Button className="w-full">
                  Filtros
                  <FunnelPlus />
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full max-w-sm overflow-y-auto remove-scroll">
                <SheetHeader>
                  <SheetTitle>Filtros de agendas</SheetTitle>
                  <SheetDescription>
                    Seleccione una fecha para ver las agendas disponibles.
                  </SheetDescription>
                </SheetHeader>
                <div className="p-4 space-y-4">
                  {/* Navegación del calendario */}
                  <div className="flex items-center justify-between mb-4">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={previousMonth}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <h3 className="text-lg font-semibold">
                      {monthNames[month - 1]} {year}
                    </h3>
                    <Button variant="outline" size="icon" onClick={nextMonth}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Calendario */}
                  {isLoadingDays ? (
                    <div className="text-center py-8">
                      Cargando calendario...
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {/* Nombres de los días */}
                      <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
                        {dayNames.map((day) => (
                          <div
                            key={day}
                            className="text-center text-sm font-medium text-muted-foreground"
                          >
                            {day}
                          </div>
                        ))}
                      </div>

                      {/* Días del mes */}
                      <div className="grid grid-cols-7 gap-1 sm:gap-2">
                        {/* Espacios vacíos antes del primer día */}
                        {Array.from({ length: startingDayOfWeek }).map(
                          (_, index) => (
                            <div key={`empty-${index}`} />
                          ),
                        )}

                        {/* Días del mes */}
                        {Array.from({ length: daysInMonth }).map((_, index) => {
                          const day = index + 1;
                          const color = getDayColor(day);
                          const selected = isSelectedDay(day);

                          return (
                            <button
                              key={day}
                              onClick={() => handleDayClick(day)}
                              className={`
                                aspect-square rounded-md p-2 text-sm font-medium
                                transition-all hover:scale-105 hover:shadow-md
                                ${color}
                                ${
                                  selected
                                    ? "ring-2 ring-offset-2 ring-primary"
                                    : ""
                                }
                              `}
                            >
                              {day}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Fecha seleccionada */}
                  {selectedDate && (
                    <div className="mt-4 p-3 bg-muted rounded-md">
                      <p className="text-sm font-medium">Fecha seleccionada:</p>
                      <p className="text-sm text-muted-foreground">
                        {selectedDate}
                      </p>
                    </div>
                  )}

                  {/* Separador */}
                  <div className="border-t my-4" />

                  {/* Filtros adicionales */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold">
                        Filtros adicionales
                      </h4>
                      <Button variant="ghost" size="sm" onClick={clearFilters}>
                        <FilterX className="h-4 w-4 mr-1" />
                        Limpiar
                      </Button>
                    </div>

                    {/* Filtro por especialidad */}
                    <div className="space-y-2">
                      <Label htmlFor="speciality">Especialidad</Label>
                      <SearchableSelect
                        id="speciality"
                        value={specialityId?.toString() || "all"}
                        onValueChange={(value) => {
                          setSpecialityId(
                            value === "all" ? null : Number(value),
                          );
                          setDoctorId(null); // Limpiar doctor al cambiar especialidad
                        }}
                        options={[
                          {
                            value: "all",
                            label: "Todas las especialidades",
                            localFilter: true,
                          },
                          ...(specialitiesData?.items?.map(
                            (speciality: Speciality) => ({
                              value: speciality.id.toString(),
                              label: speciality.name,
                            }),
                          ) ?? []),
                        ]}
                        onSearchChange={setSpecialitySearch}
                        loading={fetchingSpecialities}
                        placeholder="Todas las especialidades"
                        searchPlaceholder="Buscar especialidad..."
                        emptyText="No se encontraron especialidades."
                      />
                    </div>

                    {/* Filtro por doctor */}
                    <div className="space-y-2">
                      <Label htmlFor="doctor">Doctor</Label>
                      <SearchableSelect
                        id="doctor"
                        value={doctorId?.toString() || "all"}
                        onValueChange={(value) =>
                          setDoctorId(value === "all" ? null : Number(value))
                        }
                        disabled={!specialityId}
                        options={[
                          {
                            value: "all",
                            label: "Todos los doctores",
                            localFilter: true,
                          },
                          ...(doctorsData?.items?.map((doctor: Doctor) => ({
                            value: doctor.id.toString(),
                            label: `${doctor.name} ${doctor.lastName}`,
                          })) ?? []),
                        ]}
                        onSearchChange={setDoctorSearch}
                        loading={fetchingDoctors}
                        placeholder={
                          specialityId
                            ? "Todos los doctores"
                            : "Seleccione primero una especialidad"
                        }
                        searchPlaceholder="Buscar doctor..."
                        emptyText="No se encontraron doctores."
                      />
                    </div>

                    {/* Filtro por estado de la cita (`?state=libre` para los cupos disponibles) */}
                    <div className="space-y-2">
                      <Label htmlFor="state">Estado</Label>
                      <Select
                        value={stateFilter ?? "all"}
                        onValueChange={(value) => {
                          setStateFilter(
                            value === "all"
                              ? null
                              : (value as AppointmentStateCode),
                          );
                          setCurrentPage(1);
                        }}
                      >
                        <SelectTrigger id="state" className="w-full">
                          <SelectValue placeholder="Todos los estados" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Todos</SelectItem>
                          {APPOINTMENT_STATE_ORDER.map((code) => (
                            <SelectItem key={code} value={code}>
                              {APPOINTMENT_STATES[code].name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </Card>
          {/* En móvil los botones quedan solo con icono para que todo entre en una sola fila */}
          <Card className="py-3 px-3 shrink-0 sm:px-4">
            <div className="w-full flex items-center gap-2">
              <Button
                className="flex-1"
                variant={"outline"}
                onClick={clearFilters}
                aria-label="Limpiar filtros"
              >
                <span className="hidden sm:inline">Limpiar filtros</span>
                <BrushCleaning />
              </Button>
              <Button
                className="flex-1"
                variant={"outline"}
                onClick={handleRefresh}
                aria-label="Refrescar"
              >
                <span className="hidden sm:inline">Refrescar</span>
                <RefreshCw />
              </Button>
            </div>
          </Card>
        </div>

        <div className="flex flex-col lg:flex-row gap-4 items-start">
          {isCallEmbedded ? (
            <Card className="py-3 flex-1 min-w-0 w-full p-4">
              {/* En móvil el detalle no se abre solo al iniciar la llamada (taparía el video):
                  se accede con este botón */}
              {isMobile && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleOpenCallDetails}
                >
                  <NotebookPen />
                  Notas y anexos de la cita
                </Button>
              )}
              <div ref={slotRefCallback} />
            </Card>
          ) : isMobile ? (
            // Móvil: tarjetas en lugar de la tabla (sus 9 columnas no caben en pantalla)
            <div className="flex w-full min-w-0 flex-col gap-3 pb-6">
              {isLoadingAppointments ? (
                <Card className="py-8 text-center text-sm text-muted-foreground">
                  Cargando agendas...
                </Card>
              ) : appointments.length === 0 ? (
                <Card className="py-8 text-center text-sm text-muted-foreground">
                  No se encontraron agendas para la fecha seleccionada
                </Card>
              ) : (
                appointments.map((appointment: Appointment) =>
                  renderAppointmentCard(appointment),
                )
              )}
              {appointments.length > 0 && (
                <Card className="flex-row items-center justify-between py-2">
                  {pagination}
                </Card>
              )}
            </div>
          ) : (
            <Card className="py-3 flex-1 min-w-0 w-full">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Hora inicial</TableHead>
                    <TableHead>Hora final</TableHead>
                    <TableHead>Duración</TableHead>
                    <TableHead>Especialidad</TableHead>
                    <TableHead>Doctor</TableHead>
                    <TableHead>Paciente</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoadingAppointments ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8">
                        Cargando agendas...
                      </TableCell>
                    </TableRow>
                  ) : appointments?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8">
                        No se encontraron agendas para la fecha seleccionada
                      </TableCell>
                    </TableRow>
                  ) : (
                    appointments?.map((appointment: Appointment) => {
                      const isRowSelected =
                        selectedNotesAppointment?.id === appointment.id;

                      return (
                        <TableRow
                          key={appointment.id}
                          onClick={() => handleRowClick(appointment)}
                          className={`cursor-pointer ${
                            isRowSelected ? "bg-muted" : ""
                          }`}
                        >
                          <TableCell>{appointment.dateAppointment}</TableCell>
                          <TableCell>{appointment.startHour}</TableCell>
                          <TableCell>{appointment.endHour}</TableCell>
                          <TableCell>{appointment.duration.interval}</TableCell>
                          <TableCell>{appointment.speciality.name}</TableCell>
                          <TableCell>
                            {appointment.doctor.name}{" "}
                            {appointment.doctor.lastName}
                          </TableCell>
                          <TableCell>
                            {appointment.patient
                              ? `${appointment.patient.name} ${appointment.patient.lastname}`
                              : "-"}
                          </TableCell>
                          <TableCell>
                            <AppointmentStateBadge appointment={appointment} />
                          </TableCell>
                          <TableCell>
                            {renderAppointmentActions(appointment)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              {appointments?.length > 0 && (
                <div className="flex items-center justify-between px-4 py-2 border-t">
                  {pagination}
                </div>
              )}
            </Card>
          )}

          {/* Panel de historial (notas y estados) de la cita seleccionada.
              En móvil el mismo contenido se abre como hoja inferior (ver al final de la página) */}
          {!isMobile && currentNotesAppointment && (
            <Card
              className={cn(
                "py-3 w-full lg:w-md shrink-0 flex flex-col sticky top-0",
                // En llamada ocupa el alto visible (descontando la barra de filtros) para que
                // las notas y los anexos tengan espacio junto al video
                isCallEmbedded
                  ? "h-[calc(100dvh-15rem)] min-h-96"
                  : "max-h-[74vh]",
              )}
            >
              <div className="flex items-center justify-between px-4">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4" />
                  <p className="text-sm font-semibold">Historial de la cita</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleCloseNotesPanel}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <AppointmentDetailPanel
                appointment={currentNotesAppointment}
                compact={isCallEmbedded}
              />
            </Card>
          )}
        </div>
      </div>

      {/* Detalle de la cita en móvil: hoja inferior con la información, notas, anexos e historial.
          Al cerrarla no se limpia la selección para que el contenido no desaparezca durante la
          animación de cierre. */}
      <Sheet
        open={isMobile && isDetailSheetOpen && !!currentNotesAppointment}
        onOpenChange={setIsDetailSheetOpen}
      >
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="h-[90dvh] gap-0 overflow-y-auto rounded-t-2xl"
        >
          <SheetHeader className="flex-row items-start justify-between gap-3 border-b p-4 pr-2 text-left">
            <div className="min-w-0 space-y-1">
              <SheetTitle className="flex items-center gap-2 text-base">
                <History className="size-4" />
                Detalle de la cita
              </SheetTitle>
              <SheetDescription className="text-xs">
                Información, notas, anexos e historial de estados.
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-10 shrink-0"
                aria-label="Cerrar detalle de la cita"
              >
                <X className="size-5" />
              </Button>
            </SheetClose>
          </SheetHeader>

          {currentNotesAppointment && (
            <AppointmentDetailPanel
              appointment={currentNotesAppointment}
              variant="sheet"
              compact={isCallEmbedded}
            />
          )}
        </SheetContent>
      </Sheet>

      {/* Diálogo de confirmación para cancelar / marcar no asistió */}
      {stateAction && (
        <AppointmentStateActionDialog
          open={stateAction.open}
          onOpenChange={(open) => !open && handleCloseStateAction()}
          title={APPOINTMENT_STATE_ACTION_TEXTS[stateAction.type].title}
          description={
            APPOINTMENT_STATE_ACTION_TEXTS[stateAction.type].description
          }
          confirmLabel={
            APPOINTMENT_STATE_ACTION_TEXTS[stateAction.type].confirmLabel
          }
          notePlaceholder={
            APPOINTMENT_STATE_ACTION_TEXTS[stateAction.type].notePlaceholder
          }
          isLoading={cancelMutation.isPending || noShowMutation.isPending}
          onConfirm={handleConfirmStateAction}
        />
      )}

      {/* Diálogo para reagendar una cita asignada a otro cupo libre */}
      {rescheduleAction && (
        <RescheduleAppointmentDialog
          open={rescheduleAction.open}
          onOpenChange={(open) => !open && handleCloseReschedule()}
          appointment={rescheduleAction.appointment}
          isLoading={rescheduleMutation.isPending}
          onConfirm={handleConfirmReschedule}
        />
      )}

      {/* Diálogo de pago de la cita (enlace de pago de Wompi) */}
      {paymentAction && (
        <AppointmentPaymentDialog
          open={paymentAction.open}
          onOpenChange={(open) => !open && handleClosePayment()}
          appointment={paymentAction.appointment}
        />
      )}

      {/* Modal de asignación de citas */}
      <Dialog open={isAssignModalOpen} onOpenChange={setIsAssignModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>Asignar cita a paciente</DialogTitle>
            <DialogDescription>
              Busque y seleccione un paciente para asignar esta cita.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-4">
            {/* Información de la cita */}
            {selectedAppointment && (
              <div className="p-4 bg-muted rounded-md space-y-2">
                <h4 className="font-semibold text-sm">
                  Información de la cita
                </h4>
                <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">Fecha:</span>{" "}
                    {new Date(
                      selectedAppointment.dateAppointment,
                    ).toLocaleDateString("es-ES")}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Hora:</span>{" "}
                    {selectedAppointment.startHour} -{" "}
                    {selectedAppointment.endHour}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Especialidad:</span>{" "}
                    {selectedAppointment.speciality.name}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Doctor:</span>{" "}
                    {selectedAppointment.doctor.name}{" "}
                    {selectedAppointment.doctor.lastName}
                  </div>
                </div>
              </div>
            )}

            {/* Búsqueda de paciente */}
            <div className="space-y-2">
              <Label htmlFor="patient-search">Buscar paciente</Label>
              <Input
                id="patient-search"
                type="text"
                placeholder="Buscar por nombre, apellido, documento..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
              />
            </div>

            {/* Lista de pacientes */}
            <div className="space-y-2">
              <Label>Pacientes encontrados</Label>
              <div className="border rounded-md max-h-60 overflow-y-auto">
                {isLoadingPatients ? (
                  <div className="p-4 text-center text-sm text-muted-foreground">
                    Buscando pacientes...
                  </div>
                ) : patientsData?.items?.length === 0 ? (
                  <div className="p-4 text-center text-sm text-muted-foreground">
                    No se encontraron pacientes
                  </div>
                ) : (
                  <div className="divide-y">
                    {patientsData?.items?.map((patient: Patient) => (
                      <button
                        key={patient.id}
                        type="button"
                        onClick={() => setSelectedPatient(patient)}
                        className={`w-full p-3 text-left hover:bg-muted transition-colors ${
                          selectedPatient?.id === patient.id
                            ? "bg-primary/10 border-l-2 border-primary"
                            : ""
                        }`}
                      >
                        <div className="font-medium text-sm">
                          {patient.name} {patient.lastname}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          <span>
                            {patient.documentType.name}: {patient.document}
                          </span>
                          <span>•</span>
                          <span className="break-all">{patient.email}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Paciente seleccionado */}
            {selectedPatient && (
              <div className="p-3 bg-success/10 border border-success/20 rounded-md">
                <div className="text-sm font-medium text-success">
                  Paciente seleccionado:
                </div>
                <div className="text-sm">
                  {selectedPatient.name} {selectedPatient.lastname}
                </div>
              </div>
            )}

            {/* Botones de acción */}
            <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={handleCloseAssignModal}
                disabled={assignAppointmentMutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                onClick={handleAssignAppointment}
                disabled={
                  !selectedPatient || assignAppointmentMutation.isPending
                }
              >
                {assignAppointmentMutation.isPending
                  ? "Asignando..."
                  : "Asignar cita"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Container>
  );
};

export default ShedulesPage;
