import {
  ApprovalStatus,
  CommitteeDuty,
  LogbookStatus,
  RegistrationSource,
  TaskPriority,
  TaskStatus,
  UserRole,
} from "./types";

export function formatRoleLabel(role?: UserRole | string | null): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "Administrator Utama";
    case "ADMIN":
      return "Pimpinan / Admin Biro";
    case "STAFF":
      return "Staf Operasional";
    case "INTERN":
      return "Mahasiswa Magang";
    default:
      return "Pengguna Internal";
  }
}

export function formatApprovalStatus(status?: ApprovalStatus | string | null): {
  label: string;
  pillClass: string;
} {
  switch (status) {
    case "APPROVED":
      return { label: "Disetujui", pillClass: "pill-positive" };
    case "REJECTED":
      return { label: "Ditolak", pillClass: "pill-negative" };
    case "PENDING":
    default:
      return { label: "Menunggu Persetujuan", pillClass: "pill-warning" };
  }
}

export function formatTaskStatus(status: TaskStatus): {
  label: string;
  shortLabel: string;
  pillClass: string;
} {
  switch (status) {
    case "TODO":
      return {
        label: "Akan Dikerjakan",
        shortLabel: "Akan Dikerjakan",
        pillClass: "pill-neutral",
      };
    case "IN_PROGRESS":
      return {
        label: "Sedang Berjalan",
        shortLabel: "Berjalan",
        pillClass: "pill-brand",
      };
    case "IN_REVIEW":
      return {
        label: "Menunggu Review",
        shortLabel: "Review",
        pillClass: "pill-warning",
      };
    case "DONE":
      return {
        label: "Selesai",
        shortLabel: "Selesai",
        pillClass: "pill-positive",
      };
  }
}

export function formatTaskPriority(priority: TaskPriority): {
  label: string;
  pillClass: string;
} {
  switch (priority) {
    case "URGENT":
      return { label: "Mendesak", pillClass: "pill-negative" };
    case "HIGH":
      return { label: "Tinggi", pillClass: "pill-warning" };
    case "MEDIUM":
      return { label: "Sedang", pillClass: "pill-brand" };
    case "LOW":
    default:
      return { label: "Rendah", pillClass: "pill-neutral" };
  }
}

export function formatLogbookStatus(status: LogbookStatus): {
  label: string;
  pillClass: string;
} {
  switch (status) {
    case "APPROVED":
      return { label: "Sudah Diparaf", pillClass: "pill-positive" };
    case "REVISION":
      return { label: "Perlu Revisi", pillClass: "pill-negative" };
    case "PENDING":
    default:
      return { label: "Menunggu Paraf", pillClass: "pill-warning" };
  }
}

export function formatDayType(dayType?: string | null): string {
  switch (dayType) {
    case "WFH":
      return "Kerja Jarak Jauh";
    case "OFF":
      return "Libur";
    case "LEAVE":
      return "Izin / Sakit";
    case "WORK":
    default:
      return "Hadir di Kantor";
  }
}

export function formatCommitteeDuty(duty?: CommitteeDuty | string | null): string {
  switch (duty) {
    case "GATE_SCANNER":
      return "Petugas Pindai Gerbang";
    case "OTS_DESK":
      return "Meja Pendaftaran OTS";
    case "PROJECTOR_OP":
      return "Operator Layar Panggung";
    case "LOGISTICS":
      return "Tim Logistik Acara";
    default:
      return "Petugas Lapangan";
  }
}

export function formatRegSource(source?: RegistrationSource | string | null): string {
  switch (source) {
    case "SELF_REG":
      return "Pendaftaran Mandiri";
    case "CLASS_CODE":
      return "Jalur Kelas";
    case "BULK_IMPORT":
      return "Impor Massal";
    case "OTS_WALKIN":
      return "Daftar di Lokasi (OTS)";
    default:
      return "Terdaftar";
  }
}

export function formatAuditAction(action: string): {
  label: string;
  pillClass: string;
} {
  switch (action) {
    case "BOOTSTRAP_SUPER_ADMIN":
      return { label: "Inisialisasi Admin Utama", pillClass: "pill-brand" };
    case "AUTH_LOGIN_SUCCESS":
      return { label: "Masuk Portal", pillClass: "pill-positive" };
    case "AUTH_LOGIN_FAILED":
      return { label: "Percobaan Masuk Gagal", pillClass: "pill-negative" };
    case "AUTH_REGISTER_REQUEST":
    case "USER_SELF_REGISTER_PENDING":
      return { label: "Pengajuan Akun Baru", pillClass: "pill-warning" };
    case "AUTH_PASSWORD_CHANGED":
      return { label: "Pembaruan Kata Sandi", pillClass: "pill-brand" };
    case "AUTH_LOGOUT_ALL":
    case "AUTH_LOGOUT_ALL_DEVICES":
      return { label: "Keluar Semua Perangkat", pillClass: "pill-neutral" };
    case "OTS_DEVICE_LOCK_RESET":
      return { label: "Reset Kunci Perangkat", pillClass: "pill-warning" };
    case "ADMIN_USER_APPROVED":
      return { label: "Persetujuan Akun", pillClass: "pill-positive" };
    case "ADMIN_USER_REJECTED":
      return { label: "Penolakan Akun", pillClass: "pill-negative" };
    case "ADMIN_USER_UPDATED":
      return { label: "Pembaruan Data Pengguna", pillClass: "pill-brand" };
    case "EVENT_CREATED":
      return { label: "Kegiatan Diterbitkan", pillClass: "pill-positive" };
    case "EVENT_UPDATED":
      return { label: "Perubahan Kegiatan", pillClass: "pill-brand" };
    case "EVENT_GATE_TOGGLED":
      return { label: "Perubahan Status Gerbang", pillClass: "pill-warning" };
    case "EVENT_DELETED":
      return { label: "Penghapusan Kegiatan", pillClass: "pill-negative" };
    case "EVENT_BULK_IMPORT":
      return { label: "Impor Peserta Massal", pillClass: "pill-brand" };
    case "EVENT_COMMITTEE_UPDATED":
      return { label: "Penugasan Panitia Acara", pillClass: "pill-brand" };
    case "EVENT_COMMITTEE_REMOVED":
      return { label: "Penghapusan Panitia Acara", pillClass: "pill-neutral" };
    case "TASK_CREATED":
      return { label: "Delegasi Tugas Magang", pillClass: "pill-brand" };
    case "TASK_DELETED":
      return { label: "Penghapusan Tugas Magang", pillClass: "pill-negative" };
    case "LOGBOOK_APPROVED":
      return { label: "Paraf Logbook Disetujui", pillClass: "pill-positive" };
    case "LOGBOOK_REVISION":
      return { label: "Permintaan Revisi Logbook", pillClass: "pill-warning" };
    case "OTS_WALKIN_REGISTERED":
      return { label: "Pendaftaran Peserta OTS", pillClass: "pill-brand" };
    default:
      return {
        label: action
          .toLowerCase()
          .split("_")
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
          .join(" "),
        pillClass: "pill-neutral",
      };
  }
}

export function formatIndonesianDate(dateStr?: string | null): string {
  if (!dateStr) return "-";
  try {
    const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00+07:00` : dateStr;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    });
  } catch {
    return dateStr;
  }
}

export function formatIndonesianDateTime(isoStr?: string | null): string {
  if (!isoStr) return "-";
  try {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return (
      d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }) +
      ", " +
      d.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) +
      " WIB"
    );
  } catch {
    return isoStr;
  }
}

export function formatTimeShort(isoOrTime?: string | null): string {
  if (!isoOrTime) return "-";
  if (/^\d{2}:\d{2}/.test(isoOrTime)) return `${isoOrTime.slice(0, 5)} WIB`;
  try {
    const d = new Date(isoOrTime);
    if (Number.isNaN(d.getTime())) return "-";
    return (
      d.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    );
  } catch {
    return "-";
  }
}

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "/admin/approvals";
    case "ADMIN":
    case "STAFF":
      return "/staf";
    case "INTERN":
    default:
      return "/magang";
  }
}
