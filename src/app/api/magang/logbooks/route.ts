import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { isUuid, parsePagination } from "@/lib/api-utils";

function resolveProofStoragePath(
  rawPath: unknown,
  role: string,
  ownerScope?: string
): { ok: true; value: string | null } | { ok: false; status: number; message: string } {
  const trimmed = String(rawPath ?? "").trim().slice(0, 260);
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.includes("..") || trimmed.startsWith("/")) {
    return {
      ok: false,
      status: 400,
      message: "Path berkas bukti tidak valid.",
    };
  }
  if (role === "INTERN") {
    const prefix = `${ownerScope || ""}/`;
    if (!ownerScope || !trimmed.startsWith(prefix)) {
      return {
        ok: false,
        status: 403,
        message: "Anda hanya dapat melampirkan berkas bukti milik Anda sendiri.",
      };
    }
  }
  return { ok: true, value: trimmed };
}

function normalizeTimeValue(raw: unknown): string | null {
  const str = String(raw ?? "").trim();
  if (!str || str === "-") return null;
  const match = str.match(/^(\d{1,2})[:.](\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;
}

function mapLogbookRow(row: any) {
  const reviewer = Array.isArray(row.reviewer) ? row.reviewer[0] : row.reviewer;
  const intern = Array.isArray(row.intern) ? row.intern[0] : row.intern;
  const internUser = intern
    ? Array.isArray(intern.app_user)
      ? intern.app_user[0]
      : intern.app_user
    : null;
  return {
    id: row.id,
    internId: row.intern_id,
    internName: internUser?.full_name || null,
    internNim: intern?.nim || null,
    logDate: row.log_date,
    timeIn: row.time_in ? String(row.time_in).slice(0, 5) : "",
    timeOut: row.time_out ? String(row.time_out).slice(0, 5) : "",
    dayType: row.day_type,
    completedActivities: row.completed_activities,
    blockers: row.blockers || "",
    proofUrl: "",
    proofStoragePath: row.proof_storage_path || null,
    reviewStatus: row.review_status,
    parafBy: reviewer?.full_name || undefined,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewedAt: row.reviewed_at,
    mentorNote: row.mentor_note || undefined,
    submittedAt: row.submitted_at,
  };
}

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
  const internFilter = searchParams.get("internId") || "";
  const monthFilter = (searchParams.get("month") || "").trim();
  const reviewFilter = (searchParams.get("reviewStatus") || "").toUpperCase();
  const { page, limit, from, to } = parsePagination(req.url, 31, 100);

  if (auth.user.role === "INTERN" && !auth.user.internId) {
    return NextResponse.json({
      ok: true,
      data: { items: [], page, limit, total: 0, totalPages: 1 },
    });
  }

  let query = supabaseAdmin
    .from("intern_logbooks")
    .select(
      "id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_storage_path, review_status, reviewed_by_user_id, reviewed_at, mentor_note, submitted_at, reviewer:app_users!reviewed_by_user_id(full_name), intern:intern_profiles!intern_id(nim, app_user:app_users!intern_profiles_user_id_fkey(full_name))",
      { count: "exact" }
    )
    .order("log_date", { ascending: false })
    .range(from, to);

  if (auth.user.role === "INTERN") {
    query = query.eq("intern_id", auth.user.internId!);
  } else if (isUuid(internFilter)) {
    query = query.eq("intern_id", internFilter);
  }

  if (/^\d{4}-\d{2}$/.test(monthFilter)) {
    const startDate = `${monthFilter}-01`;
    const [yr, mo] = monthFilter.split("-").map(Number);
    const nextYr = mo === 12 ? yr + 1 : yr;
    const nextMo = mo === 12 ? 1 : mo + 1;
    const endExclusive = `${nextYr}-${String(nextMo).padStart(2, "0")}-01`;
    query = query.gte("log_date", startDate).lt("log_date", endExclusive);
  }

  if (["PENDING", "APPROVED", "REVISION"].includes(reviewFilter)) {
    query = query.eq("review_status", reviewFilter);
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat catatan logbook." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map(mapLogbookRow),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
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

  try {
    const body = await req.json();
    const targetInternId =
      auth.user.role === "INTERN"
        ? auth.user.internId
        : isUuid(body?.internId)
        ? body.internId
        : auth.user.internId;

    if (!targetInternId) {
      return NextResponse.json(
        { ok: false, message: "Profil mahasiswa magang tidak ditemukan." },
        { status: 400 }
      );
    }

    const logDate = String(body?.logDate || "").trim();
    const completedActivities = String(body?.completedActivities || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate) || !completedActivities) {
      return NextResponse.json(
        { ok: false, message: "Tanggal (YYYY-MM-DD) dan uraian kegiatan wajib diisi." },
        { status: 400 }
      );
    }

    const dayType = ["WORK", "OFF", "LEAVE", "WFH"].includes(body?.dayType)
      ? body.dayType
      : "WORK";
    const timeIn =
      dayType === "OFF" || dayType === "LEAVE"
        ? null
        : normalizeTimeValue(body?.timeIn) || "08:00:00";
    const timeOut =
      dayType === "OFF" || dayType === "LEAVE"
        ? null
        : normalizeTimeValue(body?.timeOut) || "16:00:00";

    if (timeIn && timeOut && timeOut < timeIn) {
      return NextResponse.json(
        { ok: false, message: "Jam pulang tidak boleh lebih awal dari jam masuk." },
        { status: 400 }
      );
    }

    const proofCheck = resolveProofStoragePath(
      body?.proofStoragePath,
      auth.user.role,
      auth.user.internId || auth.user.userId
    );
    if (!proofCheck.ok) {
      return NextResponse.json(
        { ok: false, message: proofCheck.message },
        { status: proofCheck.status }
      );
    }
    const proofStoragePath = proofCheck.value;

    const { data: created, error } = await supabaseAdmin
      .from("intern_logbooks")
      .insert({
        intern_id: targetInternId,
        log_date: logDate,
        time_in: timeIn,
        time_out: timeOut,
        day_type: dayType,
        completed_activities: completedActivities,
        blockers: String(body?.blockers || "").trim() || null,
        proof_storage_path: proofStoragePath,
        review_status: "PENDING",
      })
      .select(
        "id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_storage_path, review_status, reviewed_by_user_id, reviewed_at, mentor_note, submitted_at"
      )
      .single();

    if (error || !created) {
      const isDuplicate = error?.code === "23505";
      return NextResponse.json(
        {
          ok: false,
          message: isDuplicate
            ? `Catatan logbook untuk tanggal ${logDate} sudah ada.`
            : error?.message || "Gagal menyimpan logbook.",
        },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: `Catatan logbook tanggal ${logDate} berhasil disimpan.`,
        logbook: mapLogbookRow(created),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat menyimpan logbook." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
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

  try {
    const body = await req.json();
    const logId = body?.id;
    if (!isUuid(logId)) {
      return NextResponse.json(
        { ok: false, message: "ID logbook tidak valid." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabaseAdmin
      .from("intern_logbooks")
      .select("id, intern_id, day_type, review_status, time_in, time_out")
      .eq("id", logId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { ok: false, message: "Logbook tidak ditemukan." },
        { status: 404 }
      );
    }

    if (auth.user.role === "INTERN") {
      if (!auth.user.internId || existing.intern_id !== auth.user.internId) {
        return NextResponse.json(
          { ok: false, message: "Anda tidak berhak mengubah logbook orang lain." },
          { status: 403 }
        );
      }
      if (existing.review_status === "APPROVED") {
        return NextResponse.json(
          {
            ok: false,
            message: "Logbook yang sudah diparaf pembimbing tidak dapat diubah.",
          },
          { status: 403 }
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (body?.logDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.logDate))) {
      updates.log_date = String(body.logDate);
    }
    if (body?.dayType !== undefined && ["WORK", "OFF", "LEAVE", "WFH"].includes(body.dayType)) {
      updates.day_type = body.dayType;
    }
    if (body?.timeIn !== undefined) updates.time_in = normalizeTimeValue(body.timeIn);
    if (body?.timeOut !== undefined) updates.time_out = normalizeTimeValue(body.timeOut);
    if (body?.completedActivities !== undefined) {
      updates.completed_activities = String(body.completedActivities).trim();
    }
    if (body?.blockers !== undefined) {
      updates.blockers = String(body.blockers).trim() || null;
    }
    if (body?.proofStoragePath !== undefined) {
      const proofCheck = resolveProofStoragePath(
        body.proofStoragePath,
        auth.user.role,
        auth.user.internId || auth.user.userId
      );
      if (!proofCheck.ok) {
        return NextResponse.json(
          { ok: false, message: proofCheck.message },
          { status: proofCheck.status }
        );
      }
      updates.proof_storage_path = proofCheck.value;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { ok: false, message: "Tidak ada perubahan logbook yang valid." },
        { status: 400 }
      );
    }

    const effectiveDayType =
      (updates.day_type as string | undefined) || existing.day_type || "WORK";
    if (effectiveDayType === "OFF" || effectiveDayType === "LEAVE") {
      updates.time_in = null;
      updates.time_out = null;
    } else {
      const effectiveIn =
        updates.time_in !== undefined
          ? (updates.time_in as string | null)
          : existing.time_in;
      const effectiveOut =
        updates.time_out !== undefined
          ? (updates.time_out as string | null)
          : existing.time_out;
      if (effectiveIn && effectiveOut && effectiveOut < effectiveIn) {
        return NextResponse.json(
          {
            ok: false,
            message: "Jam pulang tidak boleh lebih awal dari jam masuk.",
          },
          { status: 400 }
        );
      }
    }

    if (auth.user.role === "INTERN" && existing.review_status === "REVISION") {
      updates.review_status = "PENDING";
    }

    const { data: updated, error } = await supabaseAdmin
      .from("intern_logbooks")
      .update(updates)
      .eq("id", logId)
      .select(
        "id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_storage_path, review_status, reviewed_by_user_id, reviewed_at, mentor_note, submitted_at"
      )
      .single();

    if (error || !updated) {
      const isDuplicate = error?.code === "23505";
      return NextResponse.json(
        {
          ok: false,
          message: isDuplicate
            ? "Catatan logbook untuk tanggal tersebut sudah ada."
            : error?.message || "Gagal memperbarui logbook.",
        },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Perubahan logbook disimpan.",
      logbook: mapLogbookRow(updated),
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memperbarui logbook." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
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
  const logId = searchParams.get("id") || "";
  if (!isUuid(logId)) {
    return NextResponse.json(
      { ok: false, message: "ID logbook tidak valid." },
      { status: 400 }
    );
  }

  const { data: existing } = await supabaseAdmin
    .from("intern_logbooks")
    .select("id, intern_id, review_status")
    .eq("id", logId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { ok: false, message: "Logbook tidak ditemukan." },
      { status: 404 }
    );
  }

  if (auth.user.role === "INTERN") {
    if (!auth.user.internId || existing.intern_id !== auth.user.internId) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak berhak menghapus logbook orang lain." },
        { status: 403 }
      );
    }
    if (existing.review_status === "APPROVED") {
      return NextResponse.json(
        {
          ok: false,
          message: "Logbook yang sudah diparaf pembimbing tidak dapat dihapus.",
        },
        { status: 403 }
      );
    }
  }

  const { error } = await supabaseAdmin
    .from("intern_logbooks")
    .delete()
    .eq("id", logId);

  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal menghapus baris logbook." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Baris aktivitas logbook berhasil dihapus.",
  });
}
