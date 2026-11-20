import axiosService from "@/config/axiosService";
import type { ApiResponse } from "@/interfaces/appointmentsInterface";
import type { AppointmentAnnex } from "@/interfaces/appointmentsAnnexesInterface";
import { handleAxiosError } from "@/utils/handleAxiosError";

// URL base (bajo /api) para subir los anexos de las citas
const API_URL = "/AppointmentAnnexes";

// El listado NO cuelga del prefijo /api: el backend lo expone en la ruta absoluta
// `/appointments/{appointmentId}`. Como el baseURL de axiosService termina en /api, se
// arma la URL completa sobre el origen de VITE_API_URL (con una URL absoluta axios
// ignora el baseURL). Si el backend corrige la ruta, solo hay que cambiarla aquí.
const getAnnexesListUrl = (appointmentId: number) => {
  const { origin } = new URL(
    import.meta.env.VITE_API_URL,
    window.location.origin,
  );
  return `${origin}/appointments/${appointmentId}`;
};

// Funcion para obtener los anexos (documentos) de una cita
const getAnnexesByAppointmentId = async (appointmentId: number) => {
  try {
    const response = await axiosService.get<ApiResponse<AppointmentAnnex[]>>(
      getAnnexesListUrl(appointmentId),
    );
    return response.data;
  } catch (error) {
    handleAxiosError(error, "Error obteniendo los anexos de la cita");
  }
};

// Funcion para subir uno o varios documentos a una cita (multipart, campo `files` repetido).
// El token viaja solo (interceptor de axiosService): con sesión el anexo queda con el userId
// del que sube. OJO: responde con la cita, no con los anexos; para mostrarlos hay que volver
// a pedir el listado.
const uploadAnnexes = async (appointmentId: number, files: File[]) => {
  try {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));

    const response = await axiosService.post<ApiResponse<unknown>>(
      `${API_URL}/appointments/${appointmentId}/annexes`,
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        // La API sube cada documento a Cloudinary antes de responder
        timeout: 60000,
      },
    );
    return response.data;
  } catch (error) {
    handleAxiosError(error, "Error subiendo los anexos");
  }
};

// Exportar el servicio de anexos de citas
export const appointmentsAnnexesService = {
  getAnnexesByAppointmentId,
  uploadAnnexes,
};
