import ExcelJS from "exceljs";
import { InternMember, InternLogbook } from "./types";

export interface OfficialSignerInfo {
  fullName: string;
  title?: string;
}

// Menetralkan injeksi formula spreadsheet (=, +, -, @, tab, CR)
export function sanitizeSpreadsheetText(
  val: string | number | null | undefined
): string {
  const str = String(val ?? "");
  if (!str) return "";
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function escapeHtmlCell(val: string | number | null | undefined): string {
  const safeFormula = sanitizeSpreadsheetText(val);
  return safeFormula
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeCsvCell(
  val: string | number | null | undefined
): string {
  const neutralized = sanitizeSpreadsheetText(val).replace(/"/g, '""');
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized}"`;
  }
  return neutralized;
}

export function formatLogbookDateDisplay(dateStr: string): string {
  if (!dateStr) return "-";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const day = parseInt(parts[2], 10);
    const month = parseInt(parts[1], 10);
    const year = parts[0].slice(2);
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}

export function isRedHighlightEntry(log: InternLogbook): boolean {
  if (log.dayType === "OFF" || log.dayType === "LEAVE") return true;
  const text = (log.completedActivities || "").toLowerCase();
  if (
    text.includes("izin") ||
    text.includes("libur") ||
    text.includes("hari minggu") ||
    text.includes("kontrak magang selesai")
  ) {
    return true;
  }
  if (log.logDate) {
    const d = new Date(log.logDate);
    if (!isNaN(d.getTime()) && d.getDay() === 0) {
      return true;
    }
  }
  return false;
}

function resolveSignerDisplay(
  logs: InternLogbook[],
  signer?: OfficialSignerInfo
): { fullName: string; title: string } {
  if (signer?.fullName?.trim()) {
    return {
      fullName: signer.fullName.trim(),
      title: signer.title?.trim() || "Kepala Biro Kewirausahaan",
    };
  }
  const latestParaf = logs.find((l) => l.parafBy && l.parafBy.trim())?.parafBy;
  return {
    fullName: latestParaf || "Pejabat Penandatangan Biro KWU UMB",
    title: "Kepala Biro / Pembimbing Biro Kewirausahaan",
  };
}

export function exportLogbookToOfficialExcel(
  intern: InternMember,
  logs: InternLogbook[],
  filterMonth?: string,
  signer?: OfficialSignerInfo
): void {
  const sortedLogs = [...logs].sort((a, b) =>
    a.logDate.localeCompare(b.logDate)
  );

  const filteredLogs =
    filterMonth && filterMonth !== "ALL"
      ? sortedLogs.filter((l) => l.logDate.startsWith(filterMonth))
      : sortedLogs;

  const resolvedSigner = resolveSignerDisplay(filteredLogs, signer);
  const safeFullName = escapeHtmlCell(intern.fullName || "");
  const safeNim = escapeHtmlCell(intern.nim);
  const safeProdi = escapeHtmlCell(intern.studyProgram || "Manajemen S-1");
  const safeFaculty = escapeHtmlCell(intern.faculty || "Ekonomi dan Bisnis");
  const safeWorkUnit = escapeHtmlCell(
    intern.workUnit || "Biro Kewirausahaan UMB"
  );
  const safeSignerName = escapeHtmlCell(resolvedSigner.fullName);
  const safeSignerTitle = escapeHtmlCell(resolvedSigner.title);

  const html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
        <style>
          body { font-family: "Calibri", "Arial", sans-serif; font-size: 11pt; color: #000000; }
          .meta-table { margin-bottom: 20px; border-collapse: collapse; }
          .meta-label { font-weight: bold; width: 140px; }
          .meta-colon { width: 15px; text-align: center; }
          .meta-value { font-weight: normal; }
          .logbook-table { border-collapse: collapse; width: 100%; }
          .logbook-table th, .logbook-table td { border: 1px solid #000000; padding: 6px 10px; vertical-align: top; }
          .header-row th { background-color: #FFFF00 !important; color: #000000; font-weight: bold; text-align: center; vertical-align: middle; font-size: 11pt; }
          .col-date { text-align: center; width: 85px; mso-number-format: "\\@"; }
          .col-time { text-align: center; width: 90px; mso-number-format: "\\@"; }
          .col-activity { text-align: left; width: 480px; }
          .col-paraf { text-align: center; width: 140px; font-size: 9pt; }
          .row-red td { background-color: #FF0000 !important; color: #000000; font-weight: bold; }
          .row-normal td { background-color: #FFFFFF; }
        </style>
      </head>
      <body>
        <table class="meta-table">
          <tr><td class="meta-label">Nama</td><td class="meta-colon">:</td><td class="meta-value">${safeFullName}</td></tr>
          <tr><td class="meta-label">NIM</td><td class="meta-colon">:</td><td class="meta-value">${safeNim}</td></tr>
          <tr><td class="meta-label">Prodi</td><td class="meta-colon">:</td><td class="meta-value">${safeProdi}</td></tr>
          <tr><td class="meta-label">Fakultas</td><td class="meta-colon">:</td><td class="meta-value">${safeFaculty}</td></tr>
          <tr><td class="meta-label">Unit Kerja</td><td class="meta-colon">:</td><td class="meta-value">${safeWorkUnit}</td></tr>
        </table>
        <br/>
        <table class="logbook-table">
          <thead>
            <tr class="header-row">
              <th>Tanggal</th>
              <th>Jam Masuk</th>
              <th>Jam Keluar</th>
              <th>Kegiatan</th>
              <th>Paraf (Pembimbing)</th>
            </tr>
          </thead>
          <tbody>
            ${filteredLogs
              .map((log) => {
                const isRed = isRedHighlightEntry(log);
                const dateFormatted = escapeHtmlCell(
                  formatLogbookDateDisplay(log.logDate)
                );
                const timeIn = escapeHtmlCell(
                  log.timeIn || (isRed ? "" : "08:00")
                );
                const timeOut = escapeHtmlCell(
                  log.timeOut || (isRed ? "" : "16:00")
                );
                const activitiesHtml = (log.completedActivities || "")
                  .split("\n")
                  .map((line) => escapeHtmlCell(line.trim()))
                  .filter(Boolean)
                  .join("<br/>");

                const parafLabel = escapeHtmlCell(
                  log.reviewStatus === "APPROVED"
                    ? `Paraf: ${log.parafBy || resolvedSigner.fullName}`
                    : ""
                );

                const rowClass = isRed ? "row-red" : "row-normal";
                const rowBg = isRed
                  ? 'style="background-color: #FF0000; color: #000000;"'
                  : "";

                return `
                  <tr class="${rowClass}" ${rowBg}>
                    <td class="col-date" ${rowBg}>${dateFormatted}</td>
                    <td class="col-time" ${rowBg}>${timeIn}</td>
                    <td class="col-time" ${rowBg}>${timeOut}</td>
                    <td class="col-activity" ${rowBg}>${activitiesHtml}</td>
                    <td class="col-paraf" ${rowBg}>${parafLabel}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
        <br/><br/>
        <table style="width: 100%; border: none;">
          <tr>
            <td style="width: 60%; border: none;"></td>
            <td style="width: 40%; text-align: center; border: none;">
              <p style="margin: 0; font-size: 11pt;">Mengetahui,</p>
              <p style="margin: 0; font-size: 11pt; font-weight: bold;">${safeSignerTitle}</p>
              <br/><br/><br/><br/>
              <p style="margin: 0; font-size: 11pt; font-weight: bold; text-decoration: underline;">${safeSignerName}</p>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

  const blob = new Blob([html], {
    type: "application/vnd.ms-excel;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const cleanName = intern.fullName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const monthSuffix =
    filterMonth && filterMonth !== "ALL" ? `_${filterMonth}` : "";
  a.href = url;
  a.download = `Logbook_Magang_${intern.nim}_${cleanName}${monthSuffix}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportLogbookToXlsxFile(
  intern: InternMember,
  logs: InternLogbook[],
  filterMonth?: string,
  signer?: OfficialSignerInfo
): Promise<void> {
  const sortedLogs = [...logs].sort((a, b) =>
    a.logDate.localeCompare(b.logDate)
  );
  const filteredLogs =
    filterMonth && filterMonth !== "ALL"
      ? sortedLogs.filter((l) => l.logDate.startsWith(filterMonth))
      : sortedLogs;

  const resolvedSigner = resolveSignerDisplay(filteredLogs, signer);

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
    ["Nama", ":", sanitizeSpreadsheetText(intern.fullName)],
    ["NIM", ":", sanitizeSpreadsheetText(intern.nim)],
    ["Prodi", ":", sanitizeSpreadsheetText(intern.studyProgram || "Manajemen S-1")],
    ["Fakultas", ":", sanitizeSpreadsheetText(intern.faculty || "Ekonomi dan Bisnis")],
    [
      "Unit Kerja",
      ":",
      sanitizeSpreadsheetText(intern.workUnit || "Biro Kewirausahaan UMB"),
    ],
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

  for (const log of filteredLogs) {
    const isRed = isRedHighlightEntry(log);
    const row = sheet.addRow([
      sanitizeSpreadsheetText(formatLogbookDateDisplay(log.logDate)),
      sanitizeSpreadsheetText(log.timeIn || (isRed ? "-" : "08:00")),
      sanitizeSpreadsheetText(log.timeOut || (isRed ? "-" : "16:00")),
      sanitizeSpreadsheetText(log.completedActivities),
      sanitizeSpreadsheetText(
        log.reviewStatus === "APPROVED"
          ? `Paraf: ${log.parafBy || resolvedSigner.fullName}`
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
  const titleRow = sheet.addRow(["", "", "", resolvedSigner.title]);
  titleRow.getCell(4).font = { bold: true };
  sheet.addRow([]);
  sheet.addRow([]);
  const sigRow = sheet.addRow(["", "", "", resolvedSigner.fullName]);
  sigRow.getCell(4).font = { bold: true, underline: true };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const cleanName = intern.fullName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const monthSuffix =
    filterMonth && filterMonth !== "ALL" ? `_${filterMonth}` : "";
  a.href = url;
  a.download = `Logbook_Magang_${intern.nim}_${cleanName}${monthSuffix}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
