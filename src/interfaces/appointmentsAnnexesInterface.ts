// Datos mínimos de la cita que devuelve el listado de anexos
export interface AppointmentAnnexAppointment {
  id: number;
  dateAppointment: string;
  startHour: string; // Formato HH:MM
}

// Anexo (documento) adjunto a una cita
export interface AppointmentAnnex {
  id: number;
  file: string; // URL segura del documento en Cloudinary: es el enlace para ver/descargar
  name: string; // Nombre original del archivo subido
  patientId: number | null; // null si la cita aún no tenía paciente
  // Quién lo subió: null = el paciente desde la teleconsulta (sin sesión);
  // un número = el userId del doctor/staff que lo subió con token
  userId: number | null;
  appointment: AppointmentAnnexAppointment;
}

// Para subir uno o varios anexos a una cita (multipart, el campo `files` se repite por archivo)
export interface UploadAppointmentAnnexesRequest {
  appointmentId: number;
  files: File[];
}
