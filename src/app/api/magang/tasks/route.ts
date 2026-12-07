import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid, parsePagination, sanitizeSafeHttpUrl } from "@/lib/api-utils";

const TASK_SELECT =
  "id, assigned_to_intern_id, created_by_user_id, title, description, category, priority, status, due_at, attachment_url, deliverable_url, completed_at, created_at, creator:app_users!created_by_user_id(full_name), assignee:intern_profiles!assigned_to_intern_id(id, nim, app_user:app_users!intern_profiles_user_id_fkey(full_name))";

function mapTaskRow(row: Record<string, unknown>) {
  const creator = Array.isArray(row.creator)
    ? (row.creator[0] as Record<string, unknown> | undefined)
    : (row.creator as Record<string, unknown> | null);
  const assignee = Array.isArray(row.assignee)
    ? (row.assignee[0] as Record<string, unknown> | undefined)
    : (row.assignee as Record<string, unknown> | null);
  const assigneeUser = assignee
    ? Array.isArray(assignee.app_user)
      ? (assignee.app_user[0] as Record<string, unknown> | undefined)
      : (assignee.app_user as Record<string, unknown> | null)
    : null;

  return {
    id: String(row.id || ""),
    assignedToId: row.assigned_to_intern_id ? String(row.assigned_to_intern_id) : "",
    assignedToInternId: row.assigned_to_intern_id
      ? String(row.assigned_to_intern_id)
      : null,
    assignedToName: assigneeUser?.full_name ? String(assigneeUser.full_name) : null,
    assignedToNim: assignee?.nim ? String(assignee.nim) : null,
    createdBy: creator?.full_name ? String(creator.full_name) : "Staf Biro KWU",
    createdByUserId: row.created_by_user_id ? String(row.created_by_user_id) : undefined,
    title: String(row.title || ""),
    description: row.description ? String(row.description) : "",
    category: String(row.category || "Operasional"),
    priority: String(row.priority || "MEDIUM"),
    status: String(row.status || "TODO"),
    dueDate: row.due_at ? String(row.due_at) : "",
    attachmentUrl: row.attachment_url ? String(row.attachment_url) : undefined,
    deliverableUrl: row.deliverable_url ? String(row.deliverable_url) : undefined,
    completedAt: row.completed_at ? String(row.completed_at) : undefined,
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
  const statusFilter = (searchParams.get("status") || "").toUpperCase();
  const internFilter = searchParams.get("internId") || "";
  const { page, limit, from, to } = parsePagination(req.url, 50, 100);

  if (auth.user.role === "INTERN" && !auth.user.internId) {
    return NextResponse.json({
      ok: true,
      data: { items: [], page, limit, total: 0, totalPages: 1 },
    });
  }

  let query = supabaseAdmin
    .from("intern_tasks")
    .select(TASK_SELECT, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (auth.user.role === "INTERN") {
    query = query.eq("assigned_to_intern_id", auth.user.internId!);
  } else if (isUuid(internFilter)) {
    query = query.eq("assigned_to_intern_id", internFilter);
  }

  if (["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"].includes(statusFilter)) {
    query = query.eq("status", statusFilter);
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat daftar tugas." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map((row) => mapTaskRow(row as Record<string, unknown>)),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const title = String(body?.title || "").trim().slice(0, 180);
    if (!title) {
      return NextResponse.json(
        { ok: false, message: "Judul tugas wajib diisi." },
        { status: 400 }
      );
    }

    const rawAssignee = body?.assignedToInternId || body?.assignedToId;
    if (!isUuid(rawAssignee)) {
      return NextResponse.json(
        {
          ok: false,
          message: "Pilih mahasiswa magang penanggung jawab terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    const { data: internCheck } = await supabaseAdmin
      .from("intern_profiles")
      .select("id")
      .eq("id", rawAssignee)
      .maybeSingle();

    if (!internCheck) {
      return NextResponse.json(
        {
          ok: false,
          message: "Profil mahasiswa magang yang dipilih tidak ditemukan.",
        },
        { status: 400 }
      );
    }

    const assignedToInternId = internCheck.id;

    const category = [
      "Operasional",
      "Event",
      "Publikasi",
      "Administrasi LPJ",
    ].includes(body?.category)
      ? body.category
      : "Operasional";

    const priority = ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(body?.priority)
      ? body.priority
      : "MEDIUM";

    let dueAt: string | null = null;
    const rawDueCreate = String(body?.dueAt ?? body?.dueDate ?? "").trim();
    if (rawDueCreate) {
      const parsedDue = new Date(rawDueCreate);
      if (Number.isNaN(parsedDue.getTime())) {
        return NextResponse.json(
          { ok: false, message: "Format tanggal tenggat waktu tidak valid." },
          { status: 400 }
        );
      }
      dueAt = parsedDue.toISOString();
    }

    const rawAttachmentCreate = String(body?.attachmentUrl || "").trim();
    let safeAttachmentCreate: string | null = null;
    if (rawAttachmentCreate) {
      safeAttachmentCreate = sanitizeSafeHttpUrl(rawAttachmentCreate);
      if (!safeAttachmentCreate) {
        return NextResponse.json(
          {
            ok: false,
            message: "Tautan lampiran harus diawali http:// atau https://.",
          },
          { status: 400 }
        );
      }
    }

    const { data: created, error } = await supabaseAdmin
      .from("intern_tasks")
      .insert({
        assigned_to_intern_id: assignedToInternId,
        created_by_user_id: auth.user.userId,
        title,
        description: String(body?.description || "").trim(),
        category,
        priority,
        status: "TODO",
        due_at: dueAt,
        attachment_url: safeAttachmentCreate,
      })
      .select(TASK_SELECT)
      .single();

    if (error || !created) {
      return NextResponse.json(
        { ok: false, message: error?.message || "Gagal membuat tugas baru." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "TASK_CREATED",
      entityType: "intern_tasks",
      entityId: created.id,
      metadata: { title, assignedToInternId, priority },
      req,
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Tugas berhasil didelegasikan.",
        task: mapTaskRow(created as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat membuat tugas." },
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
    const taskId = body?.id;
    if (!isUuid(taskId)) {
      return NextResponse.json(
        { ok: false, message: "ID tugas tidak valid." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabaseAdmin
      .from("intern_tasks")
      .select("id, assigned_to_intern_id")
      .eq("id", taskId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { ok: false, message: "Tugas tidak ditemukan." },
        { status: 404 }
      );
    }

    if (auth.user.role === "INTERN") {
      if (!auth.user.internId || existing.assigned_to_intern_id !== auth.user.internId) {
        return NextResponse.json(
          { ok: false, message: "Anda hanya dapat memperbarui tugas milik sendiri." },
          { status: 403 }
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (
      body?.status !== undefined &&
      ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"].includes(body.status)
    ) {
      updates.status = body.status;
      updates.completed_at =
        body.status === "DONE" ? new Date().toISOString() : null;
    }

    if (body?.deliverableUrl !== undefined) {
      const rawUrl = String(body.deliverableUrl || "").trim();
      if (!rawUrl) {
        updates.deliverable_url = null;
      } else {
        const safeUrl = sanitizeSafeHttpUrl(rawUrl);
        if (!safeUrl) {
          return NextResponse.json(
            {
              ok: false,
              message:
                "Tautan hasil kerja tidak valid. Gunakan URL lengkap diawali https:// atau http://.",
            },
            { status: 400 }
          );
        }
        updates.deliverable_url = safeUrl;
      }
    }

    if (auth.user.role !== "INTERN") {
      if (body?.title !== undefined) {
        const t = String(body.title).trim().slice(0, 180);
        if (t) updates.title = t;
      }
      if (body?.description !== undefined) {
        updates.description = String(body.description).trim();
      }
      if (body?.attachmentUrl !== undefined) {
        const rawAtt = String(body.attachmentUrl || "").trim();
        if (!rawAtt) {
          updates.attachment_url = null;
        } else {
          const safeAtt = sanitizeSafeHttpUrl(rawAtt);
          if (!safeAtt) {
            return NextResponse.json(
              {
                ok: false,
                message: "Tautan lampiran harus diawali http:// atau https://.",
              },
              { status: 400 }
            );
          }
          updates.attachment_url = safeAtt;
        }
      }
      if (
        body?.category !== undefined &&
        ["Operasional", "Event", "Publikasi", "Administrasi LPJ"].includes(
          body.category
        )
      ) {
        updates.category = body.category;
      }
      if (
        body?.priority !== undefined &&
        ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(body.priority)
      ) {
        updates.priority = body.priority;
      }
      if (body?.dueDate !== undefined || body?.dueAt !== undefined) {
        const rawDue = String(body.dueAt ?? body.dueDate ?? "").trim();
        if (!rawDue) {
          updates.due_at = null;
        } else {
          const parsedDue = new Date(rawDue);
          if (Number.isNaN(parsedDue.getTime())) {
            return NextResponse.json(
              { ok: false, message: "Format tanggal tenggat waktu tidak valid." },
              { status: 400 }
            );
          }
          updates.due_at = parsedDue.toISOString();
        }
      }
      if (body?.assignedToInternId !== undefined) {
        if (!body.assignedToInternId) {
          updates.assigned_to_intern_id = null;
        } else if (isUuid(body.assignedToInternId)) {
          const { data: internCheck } = await supabaseAdmin
            .from("intern_profiles")
            .select("id")
            .eq("id", body.assignedToInternId)
            .maybeSingle();
          if (!internCheck) {
            return NextResponse.json(
              { ok: false, message: "Profil mahasiswa magang tidak ditemukan." },
              { status: 400 }
            );
          }
          updates.assigned_to_intern_id = internCheck.id;
        } else {
          return NextResponse.json(
            { ok: false, message: "ID mahasiswa magang tidak valid." },
            { status: 400 }
          );
        }
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { ok: false, message: "Tidak ada perubahan tugas yang valid." },
        { status: 400 }
      );
    }

    const { data: updated, error } = await supabaseAdmin
      .from("intern_tasks")
      .update(updates)
      .eq("id", taskId)
      .select(TASK_SELECT)
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { ok: false, message: "Gagal memperbarui status tugas." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Perubahan tugas berhasil disimpan.",
      task: mapTaskRow(updated as Record<string, unknown>),
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memperbarui tugas." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const taskId = searchParams.get("id") || "";
  if (!isUuid(taskId)) {
    return NextResponse.json(
      { ok: false, message: "ID tugas tidak valid." },
      { status: 400 }
    );
  }

  const { data: existing } = await supabaseAdmin
    .from("intern_tasks")
    .select("id, title")
    .eq("id", taskId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json(
      { ok: false, message: "Tugas tidak ditemukan." },
      { status: 404 }
    );
  }

  const { error } = await supabaseAdmin
    .from("intern_tasks")
    .delete()
    .eq("id", taskId);

  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal menghapus tugas." },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorUserId: auth.user.userId,
    action: "TASK_DELETED",
    entityType: "intern_tasks",
    entityId: taskId,
    metadata: { title: existing.title },
    req,
  });

  return NextResponse.json({
    ok: true,
    message: `Tugas "${existing.title}" berhasil dihapus.`,
  });
}
