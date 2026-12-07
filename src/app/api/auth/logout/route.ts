import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { clearAuthCookies, requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const allDevices = Boolean(body?.allDevices);

  if (allDevices && supabaseAdmin) {
    const auth = await requireAuth(req);
    if (auth.ok) {
      await supabaseAdmin
        .from("app_users")
        .update({ session_version: auth.user.sessionVersion + 1 })
        .eq("id", auth.user.userId);

      await writeAuditLog({
        actorUserId: auth.user.userId,
        action: "AUTH_LOGOUT_ALL_DEVICES",
        entityType: "app_users",
        entityId: auth.user.userId,
        req,
      });
    }
  }

  const response = NextResponse.json({
    ok: true,
    message: "Sesi berhasil diakhiri.",
  });
  clearAuthCookies(response);
  return response;
}
