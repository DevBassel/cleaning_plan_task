import "dotenv/config";
import { createClient, type User } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, UserRole } from "../../src/types/database.js";
import { computeAuditHash } from "../../src/utils/audit-hash.js";
import {
  buildSeedScanBlueprints,
  SEED_ROOMS,
  SEED_SCHEDULES,
  type SeedAccountSpec,
} from "./seed-data.js";

const seedEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .optional()
    .default("development"),
  SUPABASE_URL: z
    .string({ error: "SUPABASE_URL is required" })
    .trim()
    .min(1)
    .pipe(z.url({ protocol: /^https?$/ })),
  SUPABASE_SECRET_KEY: z
    .string({ error: "SUPABASE_SECRET_KEY is required" })
    .trim()
    .min(1),
  SEED_ADMIN_EMAIL: z.email().default("admin@orderking.local"),
  SEED_ADMIN_PASSWORD: z.string().min(8).default("DevAdmin#2026!"),
  SEED_ADMIN_NAME: z.string().trim().min(1).default("Amina Hassan (Admin)"),
  SEED_STAFF1_EMAIL: z.email().default("staff1@orderking.local"),
  SEED_STAFF1_PASSWORD: z.string().min(8).default("DevStaff1#2026!"),
  SEED_STAFF1_NAME: z.string().trim().min(1).default("Omar Khaled"),
  SEED_STAFF2_EMAIL: z.email().default("staff2@orderking.local"),
  SEED_STAFF2_PASSWORD: z.string().min(8).default("DevStaff2#2026!"),
  SEED_STAFF2_NAME: z.string().trim().min(1).default("Nadia Samir"),
  ALLOW_PRODUCTION_SEED: z.string().optional(),
});

export type SeedEnv = z.infer<typeof seedEnvSchema>;

export interface SeedSummary {
  usersCreated: number;
  usersExisting: number;
  profilesUpserted: number;
  roomsInserted: number;
  schedulesInserted: number;
  scansInserted: number;
  auditEntriesInserted: number;
}

export function parseSeedEnv(
  rawEnv: Record<string, string | undefined> = process.env,
): SeedEnv {
  const result = seedEnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "ENV"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid seed environment configuration:\n${details}`);
  }

  if (
    result.data.NODE_ENV === "production" &&
    result.data.ALLOW_PRODUCTION_SEED !== "true"
  ) {
    throw new Error(
      "Refusing to run development seed script when NODE_ENV=production.",
    );
  }

  return result.data;
}

function buildAccountSpecs(env: SeedEnv): readonly SeedAccountSpec[] {
  return [
    {
      key: "admin",
      email: env.SEED_ADMIN_EMAIL,
      password: env.SEED_ADMIN_PASSWORD,
      name: env.SEED_ADMIN_NAME,
      role: "admin",
    },
    {
      key: "staff1",
      email: env.SEED_STAFF1_EMAIL,
      password: env.SEED_STAFF1_PASSWORD,
      name: env.SEED_STAFF1_NAME,
      role: "staff",
    },
    {
      key: "staff2",
      email: env.SEED_STAFF2_EMAIL,
      password: env.SEED_STAFF2_PASSWORD,
      name: env.SEED_STAFF2_NAME,
      role: "staff",
    },
  ] as const;
}

async function listAllAuthUsers(
  supabase: ReturnType<typeof createClient<Database>>,
): Promise<User[]> {
  const users: User[] = [];
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) {
      throw new Error(`Failed to list auth users: ${error.message}`);
    }

    users.push(...data.users);
    if (data.users.length < perPage) {
      break;
    }
    page += 1;
  }

  return users;
}

async function ensureAuthUser(
  supabase: ReturnType<typeof createClient<Database>>,
  existingByEmail: Map<string, User>,
  spec: SeedAccountSpec,
): Promise<{ userId: string; created: boolean }> {
  const normalizedEmail = spec.email.toLowerCase();
  const existing = existingByEmail.get(normalizedEmail);
  if (existing) {
    return { userId: existing.id, created: false };
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: spec.email,
    password: spec.password,
    email_confirm: true,
    user_metadata: {
      name: spec.name,
      role: spec.role,
    },
  });

  if (error || !data.user) {
    throw new Error(
      `Failed to create auth user ${spec.email}: ${error?.message ?? "no user returned"}`,
    );
  }

  existingByEmail.set(normalizedEmail, data.user);
  return { userId: data.user.id, created: true };
}

export async function runSeed(
  rawEnv: Record<string, string | undefined> = process.env,
): Promise<SeedSummary> {
  const env = parseSeedEnv(rawEnv);
  const supabase = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    },
  );

  const summary: SeedSummary = {
    usersCreated: 0,
    usersExisting: 0,
    profilesUpserted: 0,
    roomsInserted: 0,
    schedulesInserted: 0,
    scansInserted: 0,
    auditEntriesInserted: 0,
  };

  // 1. Ensure development Auth users via Supabase Auth Admin API
  const accountSpecs = buildAccountSpecs(env);
  const allUsers = await listAllAuthUsers(supabase);
  const existingByEmail = new Map<string, User>();
  for (const user of allUsers) {
    if (user.email) {
      existingByEmail.set(user.email.toLowerCase(), user);
    }
  }

  const resolvedUserIds: Record<SeedAccountSpec["key"], string> = {
    admin: "",
    staff1: "",
    staff2: "",
  };

  for (const spec of accountSpecs) {
    const result = await ensureAuthUser(supabase, existingByEmail, spec);
    resolvedUserIds[spec.key] = result.userId;
    if (result.created) {
      summary.usersCreated += 1;
    } else {
      summary.usersExisting += 1;
    }
  }

  // 2. Ensure profiles exist (idempotent; preserves existing rows without deleting anything)
  const profileRows: Array<{ id: string; name: string; role: UserRole }> =
    accountSpecs.map((spec) => ({
      id: resolvedUserIds[spec.key],
      name: spec.name,
      role: spec.role,
    }));

  const { data: upsertedProfiles, error: profileError } = await supabase
    .from("profiles")
    .upsert(profileRows, { onConflict: "id", ignoreDuplicates: true })
    .select("id");

  if (profileError) {
    throw new Error(`Failed to upsert profiles: ${profileError.message}`);
  }
  summary.profilesUpserted = upsertedProfiles?.length ?? 0;

  // 3. Seed rooms (12 rooms across 3 floors; idempotent on primary key `id`)
  const { data: insertedRooms, error: roomError } = await supabase
    .from("rooms")
    .upsert(
      SEED_ROOMS.map((room) => ({
        id: room.id,
        name: room.name,
        floor: room.floor,
        qr_token: room.qr_token,
        is_active: room.is_active,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    )
    .select("id");

  if (roomError) {
    throw new Error(`Failed to seed rooms: ${roomError.message}`);
  }
  summary.roomsInserted = insertedRooms?.length ?? 0;

  // 4. Seed cleaning_schedules assigned to staff1 and staff2
  const { data: insertedSchedules, error: scheduleError } = await supabase
    .from("cleaning_schedules")
    .upsert(
      SEED_SCHEDULES.map((schedule) => ({
        id: schedule.id,
        room_id: schedule.room_id,
        assigned_to: resolvedUserIds[schedule.assigned_to_key],
        frequency: schedule.frequency,
        window_start: schedule.window_start,
        window_end: schedule.window_end,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    )
    .select("id");

  if (scheduleError) {
    throw new Error(
      `Failed to seed cleaning_schedules: ${scheduleError.message}`,
    );
  }
  summary.schedulesInserted = insertedSchedules?.length ?? 0;

  // 5. Seed one week of representative scans (idempotent on client-generated `id`)
  const scanBlueprints = buildSeedScanBlueprints();
  const { data: insertedScans, error: scanError } = await supabase
    .from("scans")
    .upsert(
      scanBlueprints.map((scan) => ({
        id: scan.id,
        room_id: scan.room_id,
        user_id: resolvedUserIds[scan.user_key],
        scanned_at: scan.scanned_at,
        synced_at: scan.synced_at,
        checklist: scan.checklist,
        photo_url: scan.photo_url,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    )
    .select("id");

  if (scanError) {
    throw new Error(`Failed to seed scans: ${scanError.message}`);
  }
  summary.scansInserted = insertedScans?.length ?? 0;

  // 6. Append real hash-chained audit_log entries only for scans that do not
  //    already have an audit_log entry. Links cleanly to the existing chain tail.
  const { data: existingAuditRows, error: auditFetchError } = await supabase
    .from("audit_log")
    .select("id, scan_id, hash, created_at")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (auditFetchError) {
    throw new Error(
      `Failed to inspect existing audit_log: ${auditFetchError.message}`,
    );
  }

  const existingAuditedScanIds = new Set(
    (existingAuditRows ?? []).map((row) => row.scan_id),
  );
  let tailHash: string | null =
    existingAuditRows && existingAuditRows.length > 0
      ? (existingAuditRows[existingAuditRows.length - 1]?.hash ?? null)
      : null;

  for (const scan of scanBlueprints) {
    if (existingAuditedScanIds.has(scan.id)) {
      continue;
    }

    const actorId = resolvedUserIds[scan.user_key];
    const hash = computeAuditHash({
      prevHash: tailHash,
      scanId: scan.id,
      actorId,
      action: scan.audit_action,
      createdAt: scan.audit_created_at,
    });

    const { error: insertAuditError } = await supabase
      .from("audit_log")
      .insert({
        id: scan.audit_id,
        scan_id: scan.id,
        actor_id: actorId,
        action: scan.audit_action,
        created_at: scan.audit_created_at,
        prev_hash: tailHash,
        hash,
      });

    if (insertAuditError) {
      throw new Error(
        `Failed to append audit_log for scan ${scan.id}: ${insertAuditError.message}`,
      );
    }

    tailHash = hash;
    summary.auditEntriesInserted += 1;
  }

  return summary;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url ===
    new URL(`file:///${process.argv[1].replace(/\\/g, "/")}`).href;

if (isDirectExecution) {
  runSeed()
    .then((summary) => {
      console.log("Development seed completed successfully:", summary);
    })
    .catch((error: unknown) => {
      console.error(
        "Development seed failed:",
        error instanceof Error ? error.message : error,
      );
      process.exitCode = 1;
    });
}
