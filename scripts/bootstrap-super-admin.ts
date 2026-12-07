import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function hashPassword210k(plainText: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .pbkdf2Sync(plainText, salt, 210_000, 64, "sha512")
    .toString("hex");
  return {
    salt,
    hash: `v2:210000:${derived}`,
  };
}

async function main(): Promise<void> {
  loadEnvLocal();

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";

  const email = (process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = (process.env.SUPER_ADMIN_PASSWORD || "").trim();
  const fullName = (
    process.env.SUPER_ADMIN_FULL_NAME || "Super Administrator Biro KWU UMB"
  ).trim();
  const nip = (process.env.SUPER_ADMIN_NIP || "").trim() || null;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "ERROR: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local atau environment."
    );
    process.exit(1);
  }

  if (!email || !email.includes("@")) {
    console.error(
      "ERROR: SUPER_ADMIN_EMAIL wajib diisi dengan alamat email yang valid."
    );
    process.exit(1);
  }

  if (password.length < 12) {
    console.error(
      "ERROR: SUPER_ADMIN_PASSWORD wajib diisi minimal 12 karakter untuk keamanan akun Super Admin."
    );
    process.exit(1);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { salt, hash } = hashPassword210k(password);

  const { data: existing, error: lookupErr } = await adminClient
    .from("app_users")
    .select("id, session_version")
    .ilike("email", email)
    .maybeSingle();

  if (lookupErr) {
    console.error("ERROR saat memeriksa tabel app_users:", lookupErr.message);
    process.exit(1);
  }

  let superAdminId: string;

  if (existing) {
    const nextSv = (existing.session_version || 1) + 1;
    const { data: updated, error: updateErr } = await adminClient
      .from("app_users")
      .update({
        username_or_nim: email,
        password_hash: hash,
        password_salt: salt,
        full_name: fullName,
        nip_or_nim: nip,
        role: "SUPER_ADMIN",
        title: "Super Administrator Sistem Biro KWU UMB",
        can_sign_certificate: true,
        approval_status: "APPROVED",
        approved_at: new Date().toISOString(),
        must_change_password: false,
        is_active: true,
        session_version: nextSv,
      })
      .eq("id", existing.id)
      .select("id")
      .single();

    if (updateErr || !updated) {
      console.error("ERROR memperbarui akun SUPER_ADMIN:", updateErr?.message);
      process.exit(1);
    }
    superAdminId = updated.id;
    console.log("Akun SUPER_ADMIN berhasil diperbarui:", email);
  } else {
    const { data: inserted, error: insertErr } = await adminClient
      .from("app_users")
      .insert({
        email,
        username_or_nim: email,
        password_hash: hash,
        password_salt: salt,
        full_name: fullName,
        nip_or_nim: nip,
        role: "SUPER_ADMIN",
        title: "Super Administrator Sistem Biro KWU UMB",
        can_sign_certificate: true,
        approval_status: "APPROVED",
        approved_at: new Date().toISOString(),
        must_change_password: false,
        is_active: true,
        session_version: 1,
      })
      .select("id")
      .single();

    if (insertErr || !inserted) {
      console.error("ERROR membuat akun SUPER_ADMIN:", insertErr?.message);
      process.exit(1);
    }
    superAdminId = inserted.id;
    console.log("Akun SUPER_ADMIN baru berhasil dibuat:", email);
  }

  await adminClient.from("audit_logs").insert({
    actor_user_id: superAdminId,
    action: "BOOTSTRAP_SUPER_ADMIN",
    entity_type: "app_users",
    entity_id: superAdminId,
    metadata: { email, via: "cli_bootstrap" },
  });

  console.log("Bootstrap SUPER_ADMIN selesai dan tercatat di audit_logs.");
}

main().catch((err) => {
  console.error("Bootstrap gagal:", err);
  process.exit(1);
});
