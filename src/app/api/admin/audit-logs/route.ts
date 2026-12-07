import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { parsePagination, sanitizeTextParam } from "@/lib/api-utils";

export async function GET(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const actionFilter = sanitizeTextParam(searchParams.get("action") || "", 80);
  const { page, limit, from, to } = parsePagination(req.url, 30, 100);

  let query = supabaseAdmin
    .from("audit_logs")
    .select(
      "id, actor_user_id, action, entity_type, entity_id, metadata, ip_hash, created_at, app_users(full_name, role)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (actionFilter) {
    query = query.ilike("action", `%${actionFilter}%`);
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat jejak audit sistem." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map((row: any) => {
        const actor = Array.isArray(row.app_users)
          ? row.app_users[0]
          : row.app_users;
        return {
          id: row.id,
          actorUserId: row.actor_user_id,
          actorName: actor?.full_name || "Sistem / Publik",
          actorRole: actor?.role || null,
          action: row.action,
          entityType: row.entity_type,
          entityId: row.entity_id,
          metadata: row.metadata || {},
          ipHash: row.ip_hash,
          createdAt: row.created_at,
        };
      }),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
