import {
  AppUser,
  AttendanceMode,
  AuditLog,
  BureauEvent,
  EventRegistration,
  InternLogbook,
  InternMember,
  InternTask,
  PaginatedResponse,
  UserRole,
} from "./types";

export interface DbMutationResult {
  ok: boolean;
  source: "API";
  error?: unknown;
}

export interface LocalStoreSnapshot {
  events: BureauEvent[];
  interns: InternMember[];
  tasks: InternTask[];
  logbooks: InternLogbook[];
  registrations: EventRegistration[];
  updatedAt: string;
}

export async function apiFetchJson<T>(
  url: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data?: T; message?: string }> {
  try {
    const res = await fetch(url, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      ...init,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.ok === false || json?.success === false) {
      return {
        ok: false,
        status: res.status,
        message: json?.message || json?.error || `HTTP ${res.status}`,
        data: json as T,
      };
    }
    return {
      ok: true,
      status: res.status,
      data: json as T,
      message: json?.message,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : "Kesalahan jaringan.",
    };
  }
}

function normalizeAttendanceMode(
  val: unknown,
  fallback: AttendanceMode
): AttendanceMode {
  if (val === "GATEKEEPER" || val === "PROJECTOR" || val === "HYBRID") {
    return val;
  }
  return fallback;
}

export function mapEventFromDb(row: Record<string, any>): BureauEvent {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    speakerName: row.speaker_name || "",
    speakerRole: row.speaker_role || "",
    locationName: row.location_name || "",
    eventDate: row.event_date ? String(row.event_date) : "",
    startTime: row.start_time ? String(row.start_time).slice(0, 5) : "",
    endTime: row.end_time ? String(row.end_time).slice(0, 5) : "",
    quota: Number(row.quota || 0),
    registeredCount: Number(row.registered_count || 0),
    remainingQuota:
      row.remaining_quota !== undefined
        ? Number(row.remaining_quota)
        : Math.max(0, Number(row.quota || 0) - Number(row.registered_count || 0)),
    isRegistrationOpen: row.is_registration_open ?? true,
    checkinMode: normalizeAttendanceMode(row.checkin_mode, "HYBRID"),
    checkoutMode: normalizeAttendanceMode(row.checkout_mode, "PROJECTOR"),
    isCheckinOpen: row.is_checkin_open ?? false,
    isCheckoutOpen: row.is_checkout_open ?? false,
    classFasttrackCode: "",
    totpSecret: "",
    certNumberPrefix: row.cert_number_prefix || "",
    certSeqCounter: Number(row.cert_seq_counter || 0),
    signerUserId: row.signer_user_id ?? null,
    picUserId: row.pic_user_id ?? null,
    createdBy: row.created_by ?? null,
    description: row.description || "",
    category: row.category || "Seminar",
    format: row.format || "Offline",
    priceType: row.price_type === "BERBAYAR" ? "BERBAYAR" : "GRATIS",
    priceAmount: Number(row.price_amount || 0),
    mapsUrl: row.maps_url || "",
    picName: row.pic_name || "Biro Kewirausahaan UMB",
    picPhone: row.pic_phone || "",
    bannerUrl: row.banner_url || "",
    organizerName:
      row.organizer_name ||
      "Biro Pengelolaan Kewirausahaan Universitas Mercu Buana",
  };
}

export function mapRegistrationFromDb(row: Record<string, any>): EventRegistration {
  const participant = row.participants || {};
  const feedbackRow = Array.isArray(row.event_feedbacks)
    ? row.event_feedbacks[0]
    : row.event_feedbacks;
  const certRow = Array.isArray(row.certificates)
    ? row.certificates[0]
    : row.certificates;

  return {
    id: row.id,
    eventId: row.event_id,
    participantId: row.participant_id,
    participantNim: participant.nim || row.participant_nim || "",
    participantName: participant.full_name || row.participant_name || "",
    participantEmail: participant.email || row.participant_email || "",
    participantPhone: participant.phone_wa || row.participant_phone || "",
    participantClass: participant.class_label || row.participant_class || "",
    regSource: row.reg_source || "SELF_REG",
    registrationStatus: row.registration_status || "CONFIRMED",
    ticketPublicCode: row.ticket_public_code || undefined,
    ticketQrToken: row.ticket_public_code || row.ticket_qr_token || "",
    checkInAt: row.check_in_at ?? null,
    checkInMethod: row.check_in_method ?? null,
    checkedInByInternId: row.checked_in_by_user_id ?? null,
    checkedInByUserId: row.checked_in_by_user_id ?? null,
    checkOutAt: row.check_out_at ?? null,
    checkOutMethod: row.check_out_method ?? null,
    checkedOutByUserId: row.checked_out_by_user_id ?? null,
    deviceFingerprint: null,
    feedback: feedbackRow
      ? {
          id: feedbackRow.id,
          registrationId: feedbackRow.registration_id,
          ratingSpeaker: feedbackRow.rating_speaker,
          ratingMaterial: feedbackRow.rating_material,
          ratingVenue: feedbackRow.rating_venue,
          comment: feedbackRow.comment,
          submittedAt: feedbackRow.submitted_at,
        }
      : row.feedback,
    certificate: certRow
      ? {
          id: certRow.id,
          registrationId: certRow.registration_id,
          eventId: certRow.event_id,
          serialSequence: certRow.serial_sequence,
          certificateNumber: certRow.certificate_number,
          verificationCode: certRow.verification_code,
          signerNameSnapshot: certRow.signer_name_snapshot,
          signerNipSnapshot: certRow.signer_nip_snapshot,
          signerTitleSnapshot: certRow.signer_title_snapshot,
          skpPoints: Number(certRow.skp_points ?? 2),
          emailSent: Boolean(certRow.email_sent_at),
          emailSentAt: certRow.email_sent_at,
          issuedAt: certRow.issued_at,
          isRevoked: Boolean(certRow.is_revoked),
        }
      : row.certificate,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

// ==============================================================================
// CLIENT API HELPERS TERPAGINASI (v3.0)
// ==============================================================================

export async function fetchPublicEventsCatalog(params?: {
  q?: string;
  category?: string;
  format?: string;
  page?: number;
  limit?: number;
}): Promise<{ ok: boolean; data?: PaginatedResponse<BureauEvent>; message?: string }> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.category && params.category !== "Semua") qs.set("category", params.category);
  if (params?.format && params.format !== "Semua") qs.set("format", params.format);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));

  const res = await apiFetchJson<{ ok: boolean; data: PaginatedResponse<BureauEvent> }>(
    `/api/public/events?${qs.toString()}`
  );
  return { ok: res.ok, data: res.data?.data, message: res.message };
}

export async function registerPublicParticipant(payload: {
  eventSlug: string;
  nim: string;
  fullName: string;
  email: string;
  phoneWa?: string;
  classLabel?: string;
  studyProgramId?: string;
  fastTrackCode?: string;
}) {
  return apiFetchJson<{
    ok: boolean;
    alreadyRegistered?: boolean;
    message: string;
    registration?: {
      id: string;
      ticketPublicCode: string;
      ticketRawToken?: string;
      registrationStatus?: string;
    };
  }>("/api/public/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminApprovals(params?: {
  status?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  return apiFetchJson<{ ok: boolean; data: PaginatedResponse<AppUser> }>(
    `/api/admin/approvals?${qs.toString()}`
  );
}

export async function approvePendingUser(
  userId: string,
  payload: {
    role?: Exclude<UserRole, "SUPER_ADMIN">;
    nipOrNim?: string;
    title?: string;
    signatureLabel?: string;
    canSignCertificate?: boolean;
    defaultDuty?: "GATE_SCANNER" | "OTS_DESK" | "PROJECTOR_OP" | "LOGISTICS";
    cohortPeriod?: string;
  }
) {
  return apiFetchJson<{ ok: boolean; message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/approve`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function rejectPendingUser(userId: string, reason: string) {
  return apiFetchJson<{ ok: boolean; message: string }>(
    `/api/admin/users/${encodeURIComponent(userId)}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    }
  );
}

export async function fetchAdminAuditLogs(params?: {
  action?: string;
  page?: number;
  limit?: number;
}) {
  const qs = new URLSearchParams();
  if (params?.action) qs.set("action", params.action);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  return apiFetchJson<{ ok: boolean; data: PaginatedResponse<AuditLog> }>(
    `/api/admin/audit-logs?${qs.toString()}`
  );
}

export async function uploadLogbookProofFile(
  file: File,
  _internNim: string
): Promise<{
  ok: boolean;
  url: string;
  storagePath?: string;
  source: "SUPABASE_STORAGE" | "INLINE_DATA";
  message?: string;
}> {
  const initRes = await apiFetchJson<{
    ok: boolean;
    signedUploadUrl: string;
    storagePath: string;
    signedReadUrl?: string;
    message?: string;
  }>("/api/storage/upload-url", {
    method: "POST",
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      fileSize: file.size,
    }),
  });

  if (!initRes.ok || !initRes.data?.signedUploadUrl) {
    return {
      ok: false,
      url: "",
      source: "SUPABASE_STORAGE",
      message: initRes.message || "Gagal menyiapkan unggahan berkas.",
    };
  }

  try {
    const putRes = await fetch(initRes.data.signedUploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
      },
      body: file,
    });
    if (!putRes.ok) {
      return {
        ok: false,
        url: "",
        source: "SUPABASE_STORAGE",
        message: "Gagal mengunggah file ke penyimpanan terenkripsi.",
      };
    }

    return {
      ok: true,
      url: initRes.data.signedReadUrl || initRes.data.storagePath,
      storagePath: initRes.data.storagePath,
      source: "SUPABASE_STORAGE",
    };
  } catch {
    return {
      ok: false,
      url: "",
      source: "SUPABASE_STORAGE",
      message: "Koneksi gagal saat mengunggah berkas.",
    };
  }
}

// ==============================================================================
// LAPISAN KOMPATIBILITAS SEMENTARA HINGGA DEKOMPOSISI FASE 4
// Tidak lagi membuang seluruh tabel ke localStorage atau menulis langsung via anon.
// ==============================================================================

export async function fetchInitialDataFromDb(): Promise<
  LocalStoreSnapshot & { isLiveDb: boolean; dbError?: string }
> {
  const catalogRes = await fetchPublicEventsCatalog({ page: 1, limit: 25 });
  const events = catalogRes.data?.items || [];

  return {
    events,
    interns: [],
    tasks: [],
    logbooks: [],
    registrations: [],
    updatedAt: new Date().toISOString(),
    isLiveDb: catalogRes.ok,
    dbError: catalogRes.ok ? undefined : catalogRes.message,
  };
}

export function writeLocalSnapshot(_partial: Partial<LocalStoreSnapshot>): void {
  // Dihapus pada v3.0 (REQ-DB-03): tidak lagi menyimpan dump tabel di localStorage
}

export function subscribeToRealtimeSync(
  _onUpdate: (
    snapshot: Partial<LocalStoreSnapshot>,
    source: "SUPABASE" | "BROADCAST"
  ) => void,
  _options?: { skipInitialFetch?: boolean }
): () => void {
  // Dihapus pada v3.0 (REQ-DB-03): tidak lagi memicu query penuh lintas 5 tabel
  return () => {};
}

export async function dbInsertEvent(event: BureauEvent): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/staf/events", {
    method: "POST",
    body: JSON.stringify(event),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbUpdateEvent(
  eventId: string,
  partial: Partial<BureauEvent>
): Promise<DbMutationResult> {
  const res = await apiFetchJson(`/api/staf/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    body: JSON.stringify(partial),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbInsertRegistration(
  reg: EventRegistration
): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/public/register", {
    method: "POST",
    body: JSON.stringify({
      eventId: reg.eventId,
      nim: reg.participantNim,
      fullName: reg.participantName,
      email: reg.participantEmail,
      phoneWa: reg.participantPhone,
      classLabel: reg.participantClass,
      regSource: reg.regSource,
    }),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbInsertRegistrationsBatch(
  regs: EventRegistration[]
): Promise<boolean> {
  if (!regs.length) return true;
  const eventId = regs[0].eventId;
  const res = await apiFetchJson(
    `/api/staf/events/${encodeURIComponent(eventId)}/bulk-import`,
    {
      method: "POST",
      body: JSON.stringify({
        rows: regs.map((r) => ({
          nim: r.participantNim,
          fullName: r.participantName,
          email: r.participantEmail,
          phoneWa: r.participantPhone,
          classLabel: r.participantClass,
        })),
      }),
    }
  );
  return res.ok;
}

export async function dbUpdateAttendance(
  regId: string,
  type: "CHECK_IN" | "CHECK_OUT",
  data: {
    timestamp: string;
    method: "SCANNER" | "DYNAMIC_QR" | "OTS_MANUAL";
    internId?: string | null;
  }
): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/scanner/scan", {
    method: "POST",
    body: JSON.stringify({
      registrationId: regId,
      phase: type === "CHECK_IN" ? "IN" : "OUT",
      method: data.method,
    }),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbUpdateEvaluationAndCertificate(
  regId: string,
  feedback: NonNullable<EventRegistration["feedback"]>,
  _certificate: NonNullable<EventRegistration["certificate"]>
): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/public/evaluate", {
    method: "POST",
    body: JSON.stringify({
      registrationId: regId,
      ratingSpeaker: feedback.ratingSpeaker,
      ratingMaterial: feedback.ratingMaterial,
      ratingVenue: feedback.ratingVenue,
      comment: feedback.comment,
    }),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbInsertLogbook(
  entry: InternLogbook
): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/magang/logbooks", {
    method: "POST",
    body: JSON.stringify(entry),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbUpdateLogbook(
  logId: string,
  partial: Partial<InternLogbook>
): Promise<boolean> {
  const res = await apiFetchJson("/api/magang/logbooks", {
    method: "PATCH",
    body: JSON.stringify({ id: logId, ...partial }),
  });
  return res.ok;
}

export async function dbDeleteLogbook(logId: string): Promise<boolean> {
  const res = await apiFetchJson(
    `/api/magang/logbooks?id=${encodeURIComponent(logId)}`,
    { method: "DELETE" }
  );
  return res.ok;
}

export async function dbUpdateLogbookParaf(
  entryIds: string[],
  _parafBy: string,
  mentorNote?: string
): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/staf/logbooks/paraf", {
    method: "POST",
    body: JSON.stringify({
      logbookIds: entryIds,
      reviewStatus: "APPROVED",
      mentorNote,
    }),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbInsertTask(task: InternTask): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/magang/tasks", {
    method: "POST",
    body: JSON.stringify(task),
  });
  return { ok: res.ok, source: "API", error: res.message };
}

export async function dbUpdateTaskStatus(
  taskId: string,
  status: InternTask["status"],
  completedAt?: string
): Promise<DbMutationResult> {
  const res = await apiFetchJson("/api/magang/tasks", {
    method: "PATCH",
    body: JSON.stringify({ id: taskId, status, completedAt }),
  });
  return { ok: res.ok, source: "API", error: res.message };
}
