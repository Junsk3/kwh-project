export type UserRole = "SUPER_ADMIN" | "ADMIN" | "STAFF" | "INTERN";
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
export type LogbookStatus = "PENDING" | "APPROVED" | "REVISION";
export type AttendanceMode = "GATEKEEPER" | "PROJECTOR" | "HYBRID";
export type CommitteeDuty = "GATE_SCANNER" | "OTS_DESK" | "PROJECTOR_OP" | "LOGISTICS";
export type RegistrationSource = "SELF_REG" | "BULK_IMPORT" | "OTS_WALKIN" | "CLASS_CODE";
export type AttendanceMethod = "SCANNER" | "DYNAMIC_QR" | "DYNAMIC_PIN" | "OTS_MANUAL";

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface StudyProgram {
  id: string;
  code: string;
  name: string;
  facultyName: string;
  createdAt?: string;
}

export interface AppUser {
  id: string;
  email?: string | null;
  usernameOrNim: string;
  fullName: string;
  nipOrNim?: string | null;
  role: UserRole;
  title?: string | null;
  signatureLabel?: string | null;
  canSignCertificate: boolean;
  approvalStatus: ApprovalStatus;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectionReason?: string | null;
  mustChangePassword: boolean;
  isActive: boolean;
  sessionVersion: number;
  internId?: string;
  lastLoginAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface InternProfile {
  id: string;
  userId: string;
  nim: string;
  fullName: string;
  email?: string | null;
  studyProgramId?: string | null;
  studyProgramName?: string;
  facultyName?: string;
  phoneWa?: string | null;
  workUnit: string;
  defaultDuty: CommitteeDuty;
  cohortPeriod?: string | null;
  mentorUserId?: string | null;
  createdAt?: string;
}

export interface InternMember {
  id: string;
  userId?: string;
  nim: string;
  fullName: string;
  initials: string;
  hueBg: string;
  hueInk: string;
  email: string;
  phoneWa: string;
  studyProgram: string;
  faculty?: string;
  workUnit?: string;
  dutyRole: CommitteeDuty;
  shiftNote: string;
  mentorUserId?: string | null;
}

export interface Participant {
  id: string;
  nim: string;
  fullName: string;
  email: string;
  phoneWa?: string | null;
  studyProgramId?: string | null;
  classLabel?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BureauEvent {
  id: string;
  slug: string;
  title: string;
  speakerName: string;
  speakerRole: string;
  locationName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  quota: number;
  registeredCount?: number;
  remainingQuota?: number;
  isRegistrationOpen?: boolean;
  checkinMode: AttendanceMode;
  checkoutMode: AttendanceMode;
  isCheckinOpen: boolean;
  isCheckoutOpen: boolean;
  classFasttrackCode: string;
  totpSecret: string;
  certNumberPrefix: string;
  certSeqCounter?: number;
  signerUserId?: string | null;
  picUserId?: string | null;
  createdBy?: string | null;
  description?: string;
  category?: "Seminar" | "Workshop" | "Lomba" | "Meetup" | "Expo" | "Pelatihan";
  format?: "Offline" | "Online" | "Hybrid";
  priceType?: "GRATIS" | "BERBAYAR";
  priceAmount?: number;
  mapsUrl?: string;
  picName?: string;
  picPhone?: string;
  bannerUrl?: string;
  organizerName?: string;
}

export interface EventCommittee {
  id: string;
  eventId: string;
  internId: string;
  internName?: string;
  internNim?: string;
  dutyRole: CommitteeDuty;
  shiftNote?: string | null;
  createdAt?: string;
}

export interface AiCopywriterOutput {
  suggestedTitle: string;
  description: string;
  keyTakeaways: string[];
  whatsappBroadcast: string;
  instagramCaption: string;
  waBroadcast?: string;
  igCaption?: string;
}

export interface AiEvaluationSummaryOutput {
  headline: string;
  executiveSummary: string;
  strengths: string[];
  improvements: string[];
  actionItems: string[];
  lpjParagraph: string;
}

export interface TicketLookupItem extends EventRegistration {
  eventTitle?: string;
  eventDate?: string;
  eventSlug?: string;
}

export interface AttendanceLog {
  id: string;
  registrationId: string;
  eventId: string;
  phase: "IN" | "OUT";
  method: AttendanceMethod;
  actorUserId?: string | null;
  ipHash?: string | null;
  userAgent?: string | null;
  scannedAt: string;
}

export interface EventFeedback {
  id?: string;
  registrationId?: string;
  ratingSpeaker: number;
  ratingMaterial: number;
  ratingVenue: number;
  comment: string;
  submittedAt: string;
}

export interface CertificateRecord {
  id?: string;
  registrationId?: string;
  eventId?: string;
  serialSequence?: number;
  certificateNumber: string;
  verificationCode: string;
  signerNameSnapshot?: string;
  signerNipSnapshot?: string | null;
  signerTitleSnapshot?: string;
  skpPoints?: number;
  emailSent?: boolean;
  emailSentAt?: string | null;
  issuedAt: string;
  isRevoked?: boolean;
}

export interface EventRegistration {
  id: string;
  eventId: string;
  participantId?: string;
  participantNim: string;
  participantName: string;
  participantEmail: string;
  participantPhone: string;
  participantClass: string;
  regSource: RegistrationSource;
  registrationStatus?: "CONFIRMED" | "CANCELLED";
  ticketPublicCode?: string;
  ticketQrToken: string;
  checkInAt: string | null;
  checkInMethod: AttendanceMethod | null;
  checkedInByInternId: string | null;
  checkedInByUserId?: string | null;
  checkOutAt: string | null;
  checkOutMethod: AttendanceMethod | null;
  checkedOutByUserId?: string | null;
  deviceFingerprint: string | null;
  feedback?: EventFeedback;
  certificate?: CertificateRecord;
  createdAt: string;
}

export interface InternTask {
  id: string;
  assignedToId: string;
  assignedToInternId?: string | null;
  assignedToName?: string | null;
  assignedToNim?: string | null;
  createdBy: string;
  createdByUserId?: string;
  title: string;
  description: string;
  category: "Operasional" | "Event" | "Publikasi" | "Administrasi LPJ";
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string;
  attachmentUrl?: string;
  deliverableUrl?: string;
  completedAt?: string;
}

export interface InternLogbook {
  id: string;
  internId: string;
  internName?: string | null;
  internNim?: string | null;
  logDate: string;
  timeIn?: string;
  timeOut?: string;
  dayType?: "WORK" | "OFF" | "LEAVE" | "WFH";
  completedActivities: string;
  blockers: string;
  proofUrl: string;
  proofStoragePath?: string | null;
  reviewStatus: LogbookStatus;
  parafBy?: string;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  mentorNote?: string;
  submittedAt: string;
}

export interface AuditLog {
  id: string;
  actorUserId?: string | null;
  actorName?: string | null;
  actorRole?: UserRole | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata: Record<string, unknown>;
  ipHash?: string | null;
  createdAt: string;
}
