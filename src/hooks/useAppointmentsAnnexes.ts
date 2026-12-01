import type { UploadAppointmentAnnexesRequest } from "@/interfaces/appointmentsAnnexesInterface";
import { appointmentsAnnexesService } from "@/services/appointmentsAnnexesService";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// Durante la teleconsulta, doctor y paciente suben documentos y cada uno debe ver los del
// otro casi al instante, sin recargar. Se refresca seguido (no 30s) para que el adjunto del
// otro aparezca "de una". Sigue siendo polling: para push inmediato haría falta WebSockets/SignalR.
// No refresca con la pestaña en segundo plano (refetchIntervalInBackground: false).
export const ANNEXES_REFETCH_INTERVAL = 7_000;

// Hook para obtener los anexos (documentos) de una cita
export const useAppointmentAnnexes = (appointmentId: number) => {
  return useQuery({
    queryKey: ["appointmentAnnexes", appointmentId],
    queryFn: () => {
      if (!appointmentId) throw new Error("El ID de la cita es requerido");
      return appointmentsAnnexesService.getAnnexesByAppointmentId(
        appointmentId,
      );
    },
    enabled: !!appointmentId,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: ANNEXES_REFETCH_INTERVAL,
    refetchIntervalInBackground: false,
  });
};

// Hook para subir uno o varios anexos a una cita. El POST responde con la cita (no con los
// anexos), por eso se vuelve a pedir el listado. Se usa onSettled (no onSuccess) para
// refrescar también si la petición falla o vence a mitad de camino, porque el servidor pudo
// alcanzar a guardar algún documento.
export const useUploadAppointmentAnnexes = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ appointmentId, files }: UploadAppointmentAnnexesRequest) =>
      appointmentsAnnexesService.uploadAnnexes(appointmentId, files),
    onSettled: (_data, _error, { appointmentId }) => {
      queryClient.invalidateQueries({
        queryKey: ["appointmentAnnexes", appointmentId],
      });
    },
  });
};
