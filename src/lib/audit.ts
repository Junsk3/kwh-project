import { supabaseAdmin } from "./supabase";
import { getClientIpHash } from "./rate-limit";

export interface AuditLogInput {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  req?: Request;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    const ipHash = input.req ? getClientIpHash(input.req) : null;
    await supabaseAdmin.from("audit_logs").insert({
      actor_user_id: input.actorUserId ?? null,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      metadata: input.metadata ?? {},
      ip_hash: ipHash,
    });
  } catch (err) {
    console.error("Gagal menulis audit_logs:", err);
  }
}
