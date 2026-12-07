import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { isUuid } from "@/lib/api-utils";
import {
  formatLogbookDateDisplay,
  isRedHighlightEntry,
  sanitizeSpreadsheetText,
} from "@/lib/excel-export";
import { InternLogbook } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const auth = await requireAuth(req, [
    "SUPER_ADMIN",
    "ADMIN",
    "STAFF",
    "INTERN",
  ]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const monthFilter = (searchParams.get("month") || "").trim();
  const requestedInternId = searchParams.get("internId") || "";

  const targetInternId =
    auth.user.role === "INTERN"
      ? auth.user.internId
      : isUuid(requestedInternId)
      ? requestedInternId
      : null;

  if (!targetInternId) {
    return NextResponse.json(
      {
        ok: false,
        message:
          auth.user.role === "INTERN"
            ? "Profil mahasiswa magang tidak ditemukan."
            : "Pilih mahasiswa magang terlebih dahulu untuk mengunduh logbook Excel.",
      },
      { status: 400 }
    );
  }

  const { data: profile, error: profErr } = await supabaseAdmin
    .from("intern_profiles")
    .select(
      "id, nim, work_unit, app_user:app_users!intern_profiles_user_id_fkey(full_name), study_programs(name, faculty_name)"
    )
    .eq("id", targetInternId)
    .maybeSingle();

  if (profErr || !profile) {
    return NextResponse.json(
      { ok: false, message: "Data profil mahasiswa magang tidak ditemukan." },
      { status: 404 }
    );
  }

  let logQuery = supabaseAdmin
    .from("intern_logbooks")
    .select(
      "id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, review_status, mentor_note, submitted_at, reviewer:app_users!reviewed_by_user_id(full_name)"
    )
    .eq("intern_id", targetInternId)
    .order("log_date", { ascending: true });

  if (/^\d{4}-\d{2}$/.test(monthFilter)) {
    const startDate = `${monthFilter}-01`;
    const [yr, mo] = monthFilter.split("-").map(Number);
    const nextYr = mo === 12 ? yr + 1 : yr;
    const nextMo = mo === 12 ? 1 : mo + 1;
    const endExclusive = `${nextYr}-${String(nextMo).padStart(2, "0")}-01`;
    logQuery = logQuery.gte("log_date", startDate).lt("log_date", endExclusive);
  }

  const [{ data: logRows, error: logErr }, { data: signerRow }] =
    await Promise.all([
      logQuery,
      supabaseAdmin
        .from("app_users")
        .select("full_name, title")
        .eq("can_sign_certificate", true)
        .eq("approval_status", "APPROVED")
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

  if (logErr) {
    return NextResponse.json(
      { ok: false, message: "Gagal mengambil data logbook untuk ekspor." },
      { status: 500 }
    );
  }

  const logs: InternLogbook[] = (logRows || []).map((row: any) => {
    const reviewer = Array.isArray(row.reviewer) ? row.reviewer[0] : row.reviewer;
    return {
      id: row.id,
      internId: row.intern_id,
      logDate: row.log_date,
      timeIn: row.time_in ? String(row.time_in).slice(0, 5) : "",
      timeOut: row.time_out ? String(row.time_out).slice(0, 5) : "",
      dayType: row.day_type,
      completedActivities: row.completed_activities,
      blockers: row.blockers || "",
      proofUrl: "",
      reviewStatus: row.review_status,
      parafBy: reviewer?.full_name || undefined,
      mentorNote: row.mentor_note || undefined,
      submittedAt: row.submitted_at,
    };
  });

  if (logs.length === 0) {
    return NextResponse.json(
      { ok: false, message: "Belum ada entri logbook pada periode yang dipilih." },
      { status: 404 }
    );
  }

  const appUser = Array.isArray((profile as any).app_user)
    ? (profile as any).app_user[0]
    : (profile as any).app_user;
  const studyProg = Array.isArray((profile as any).study_programs)
    ? (profile as any).study_programs[0]
    : (profile as any).study_programs;

  const fullName = String(appUser?.full_name || "Mahasiswa Magang");
  const nim = String(profile.nim || "");
  const prodiName = String(studyProg?.name || "Program Studi Universitas Mercu Buana");
  const facultyName = String(studyProg?.faculty_name || "Universitas Mercu Buana");
  const workUnit = String(profile.work_unit || "Biro Kewirausahaan UMB");

  const latestParaf = logs.find((l) => l.parafBy && l.parafBy.trim())?.parafBy;
  const signerName =
    signerRow?.full_name || latestParaf || "Pejabat Penandatangan Biro KWU UMB";
  const signerTitle =
    signerRow?.title || "Kepala Biro Kewirausahaan Universitas Mercu Buana";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Biro Kewirausahaan UMB";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Logbook Magang");
  sheet.columns = [
    { width: 15 },
    { width: 14 },
    { width: 14 },
    { width: 65 },
    { width: 28 },
  ];

  const metaRows: [string, string, string][] = [
    ["Nama", ":", sanitizeSpreadsheetText(fullName)],
    ["NIM", ":", sanitizeSpreadsheetText(nim)],
    ["Prodi", ":", sanitizeSpreadsheetText(prodiName)],
    ["Fakultas", ":", sanitizeSpreadsheetText(facultyName)],
    ["Unit Kerja", ":", sanitizeSpreadsheetText(workUnit)],
  ];

  for (const row of metaRows) {
    const added = sheet.addRow(row);
    added.getCell(1).font = { bold: true };
  }

  sheet.addRow([]);

  const headerRow = sheet.addRow([
    "Tanggal",
    "Jam Masuk",
    "Jam Keluar",
    "Kegiatan",
    "Paraf (Pembimbing)",
  ]);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FF000000" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFFFFF00" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = {
      top: { style: "thin" },
      left: { style: "thin" },
      bottom: { style: "thin" },
      right: { style: "thin" },
    };
  });

  for (const log of logs) {
    const isRed = isRedHighlightEntry(log);
    const row = sheet.addRow([
      sanitizeSpreadsheetText(formatLogbookDateDisplay(log.logDate)),
      sanitizeSpreadsheetText(log.timeIn || (isRed ? "-" : "08:00")),
      sanitizeSpreadsheetText(log.timeOut || (isRed ? "-" : "16:00")),
      sanitizeSpreadsheetText(log.completedActivities),
      sanitizeSpreadsheetText(
        log.reviewStatus === "APPROVED"
          ? `Paraf: ${log.parafBy || signerName}`
          : ""
      ),
    ]);

    row.eachCell((cell, colNumber) => {
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
      cell.alignment = {
        vertical: "top",
        horizontal: colNumber === 4 ? "left" : "center",
        wrapText: true,
      };
      if (isRed) {
        cell.font = { bold: true, color: { argb: "FF831C1E" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFFEDEA" },
        };
      }
    });
  }

  sheet.addRow([]);
  sheet.addRow(["", "", "", "Mengetahui,"]);
  const titleRow = sheet.addRow(["", "", "", sanitizeSpreadsheetText(signerTitle)]);
  titleRow.getCell(4).font = { bold: true };
  sheet.addRow([]);
  sheet.addRow([]);
  const sigRow = sheet.addRow(["", "", "", sanitizeSpreadsheetText(signerName)]);
  sigRow.getCell(4).font = { bold: true, underline: true };

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const safeNim = nim.replace(/[^a-zA-Z0-9_-]/g, "") || "intern";
  const safeName = fullName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "Magang";
  const monthSuffix = /^\d{4}-\d{2}$/.test(monthFilter) ? `_${monthFilter}` : "";
  const fileName = `Logbook_Magang_${safeNim}_${safeName}${monthSuffix}.xlsx`;

  return new NextResponse(new Uint8Array(rawBuffer as ArrayBuffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
