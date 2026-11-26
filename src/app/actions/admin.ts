"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { saveSettings } from "@/lib/settings";
import type { OrderStatus, Role } from "@/lib/types";

const ALLOWED_STATUS: OrderStatus[] = [
  "pending",
  "review",
  "verified",
  "completed",
  "cancelled",
];

export async function updateOrderStatusAction(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status")) as OrderStatus;

  if (!Number.isInteger(id) || id <= 0) return;
  if (!ALLOWED_STATUS.includes(status)) return;

  const db = await getDb();
  const now = new Date().toISOString();

  if (status === "verified") {
    await db.execute({
      sql: "UPDATE service_orders SET status = ?, verified_by = ?, verified_at = ?, updated_at = ? WHERE id = ?",
      args: [status, user.name, now, now, id],
    });
  } else {
    await db.execute({
      sql: "UPDATE service_orders SET status = ?, updated_at = ? WHERE id = ?",
      args: [status, now, id],
    });
  }

  revalidatePath("/admin/joki");
  revalidatePath(`/admin/joki/${id}`);
}

export async function saveOrderNoteAction(formData: FormData) {
  await requireUser();
  const id = Number(formData.get("id"));
  const note = String(formData.get("internal_note") || "")
    .trim()
    .slice(0, 2000);

  if (!Number.isInteger(id) || id <= 0) return;

  const db = await getDb();
  await db.execute({
    sql: "UPDATE service_orders SET internal_note = ?, updated_at = ? WHERE id = ?",
    args: [note, new Date().toISOString(), id],
  });

  revalidatePath(`/admin/joki/${id}`);
}

export async function saveSettingsAction(formData: FormData) {
  await requireAdmin();

  const keys = [
    "site_name",
    "site_tagline",
    "wa_number",
    "wa_number_2",
    "x_username",
    "announcement",
    "event_success_note",
  ];

  const values: Record<string, string> = {};
  for (const key of keys) {
    values[key] = String(formData.get(key) || "").trim();
  }
  values.orders_open = formData.get("orders_open") ? "1" : "0";
  values.ticket_ofc_enabled = formData.get("ticket_ofc_enabled") ? "1" : "0";
  values.ticket_general_enabled = formData.get("ticket_general_enabled")
    ? "1"
    : "0";

  await saveSettings(values);

  revalidatePath("/admin/settings");
  revalidatePath("/");
}

/**
 * Simpan harga katalog member dari /admin/katalog.
 * Field memakai nama `2s:{id}`, `l4:{id}` (MnG 1–4), `h20:{id}` (MnG 5–20).
 */
export async function saveMemberCatalogAction(formData: FormData) {
  await requireAdmin();

  type Draft = { price2s?: number; mngLow?: number; mngHigh?: number };
  const drafts = new Map<number, Draft>();

  for (const [key, value] of formData.entries()) {
    const match = /^(2s|l4|h20):(\d+)$/.exec(key);
    if (!match) continue;

    const id = Number(match[2]);
    const price = Number(value);
    if (
      value === "" ||
      !Number.isInteger(price) ||
      price < 0 ||
      price > 10_000_000
    ) {
      redirect("/admin/katalog?error=invalid");
    }

    const draft = drafts.get(id) ?? {};
    if (match[1] === "2s") draft.price2s = price;
    else if (match[1] === "l4") draft.mngLow = price;
    else draft.mngHigh = price;
    drafts.set(id, draft);
  }

  if (drafts.size === 0) {
    redirect("/admin/katalog?error=invalid");
  }

  const statements: Array<{ sql: string; args: Array<number> }> = [];
  for (const [id, draft] of drafts) {
    if (
      draft.price2s === undefined ||
      draft.mngLow === undefined ||
      draft.mngHigh === undefined
    ) {
      redirect("/admin/katalog?error=invalid");
    }
    statements.push({
      sql: "UPDATE member_catalog SET price_2s = ?, mng_low = ?, mng_high = ? WHERE id = ?",
      args: [draft.price2s, draft.mngLow, draft.mngHigh, id],
    });
  }

  const db = await getDb();
  await db.batch(statements, "write");

  revalidatePath("/admin/katalog");
  revalidatePath("/");
  redirect("/admin/katalog?saved=1");
}

export async function addUserAction(formData: FormData) {
  await requireAdmin();

  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") || "");
  const role = String(formData.get("role") || "verifier") as Role;

  if (!name || !email || password.length < 8) {
    redirect("/admin/team?error=invalid");
  }
  if (role !== "admin" && role !== "verifier") {
    redirect("/admin/team?error=invalid");
  }

  try {
    const db = await getDb();
    await db.execute({
      sql: "INSERT INTO users (name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
      args: [name, email, hashPassword(password), role, new Date().toISOString()],
    });
  } catch {
    redirect("/admin/team?error=exists");
  }

  revalidatePath("/admin/team");
}

export async function toggleUserAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = Number(formData.get("id"));
  const active = Number(formData.get("active")) === 1 ? 0 : 1;

  if (!Number.isInteger(id) || id <= 0) return;
  if (id === admin.id) redirect("/admin/team?error=self");

  const db = await getDb();
  await db.execute({
    sql: "UPDATE users SET active = ? WHERE id = ?",
    args: [active, id],
  });
  revalidatePath("/admin/team");
}

export async function resetPasswordAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = Number(formData.get("id"));
  const password = String(formData.get("password") || "");

  if (!Number.isInteger(id) || id <= 0 || password.length < 8) {
    redirect("/admin/team?error=password");
  }
  if (id === admin.id) {
    // allow changing own password
  }

  const db = await getDb();
  await db.execute({
    sql: "UPDATE users SET password_hash = ? WHERE id = ?",
    args: [hashPassword(password), id],
  });

  await db.execute({
    sql: "DELETE FROM sessions WHERE user_id = ?",
    args: [id],
  });
  revalidatePath("/admin/team");
}

/* ------------------------------------------------------------------
   V3 — event tiket konser
   ------------------------------------------------------------------ */

export async function saveEventAction(formData: FormData) {
  await requireAdmin();

  const id = Number(formData.get("eventId"));
  const name = String(formData.get("name") || "").trim().slice(0, 160);
  const venue = String(formData.get("venue") || "").trim().slice(0, 160);
  const showAt = String(formData.get("show_at") || "").trim();
  const maxTickets = Number(formData.get("max_tickets") || 4);

  if (!Number.isInteger(id) || id <= 0 || !name) {
    redirect("/admin/event?error=invalid");
  }
  if (
    !Number.isInteger(maxTickets) ||
    maxTickets < 1 ||
    maxTickets > 4
  ) {
    redirect("/admin/event?error=invalid");
  }

  // simpan sebagai WIB (+07:00) supaya tampilan tidak bergeser
  const iso =
    showAt && showAt.length >= 16
      ? `${showAt.slice(0, 16)}:00+07:00`
      : "";

  const db = await getDb();
  await db.execute({
    sql: "UPDATE events SET name = ?, venue = ?, show_at = ?, max_tickets = ? WHERE id = ?",
    args: [name, venue, iso, maxTickets, id],
  });

  revalidatePath("/admin/event");
  revalidatePath("/");
  redirect("/admin/event?saved=1");
}

export async function saveEventSectionsAction(formData: FormData) {
  await requireAdmin();

  type Draft = { price?: number; fee?: number; open?: number };
  const drafts = new Map<number, Draft>();

  for (const [key, value] of formData.entries()) {
    const match = /^(price|fee|open):(\d+)$/.exec(key);
    if (!match) continue;
    const id = Number(match[2]);
    const draft = drafts.get(id) ?? { open: 0 };

    if (match[1] === "open") {
      draft.open = 1;
    } else {
      const amount = Number(value);
      if (
        value === "" ||
        !Number.isInteger(amount) ||
        amount < 0 ||
        amount > 20_000_000
      ) {
        redirect("/admin/event?error=invalid");
      }
      if (match[1] === "price") draft.price = amount;
      else draft.fee = amount;
    }
    drafts.set(id, draft);
  }

  if (drafts.size === 0) redirect("/admin/event?error=invalid");

  const statements: Array<{ sql: string; args: Array<number> }> = [];
  for (const [id, draft] of drafts) {
    if (draft.price === undefined || draft.fee === undefined) {
      redirect("/admin/event?error=invalid");
    }
    statements.push({
      sql: "UPDATE sections SET price = ?, joki_fee = ?, is_open = ? WHERE id = ?",
      args: [draft.price, draft.fee, draft.open ?? 0, id],
    });
  }

  const db = await getDb();
  await db.batch(statements, "write");

  revalidatePath("/admin/event");
  revalidatePath("/");
  redirect("/admin/event?saved=1");
}

export async function updateEventOrderStatusAction(formData: FormData) {
  const user = await requireUser();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status")) as OrderStatus;

  if (!Number.isInteger(id) || id <= 0) return;
  if (!ALLOWED_STATUS.includes(status)) return;

  const db = await getDb();
  const now = new Date().toISOString();

  if (status === "verified") {
    await db.execute({
      sql: "UPDATE orders SET status = ?, verified_by = ?, verified_at = ?, updated_at = ? WHERE id = ?",
      args: [status, user.name, now, now, id],
    });
  } else {
    await db.execute({
      sql: "UPDATE orders SET status = ?, updated_at = ? WHERE id = ?",
      args: [status, now, id],
    });
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/tiket/${id}`);
}

export async function saveEventOrderNoteAction(formData: FormData) {
  await requireUser();
  const id = Number(formData.get("id"));
  const note = String(formData.get("internal_note") || "")
    .trim()
    .slice(0, 2000);

  if (!Number.isInteger(id) || id <= 0) return;

  const db = await getDb();
  await db.execute({
    sql: "UPDATE orders SET internal_note = ?, updated_at = ? WHERE id = ?",
    args: [note, new Date().toISOString(), id],
  });

  revalidatePath(`/admin/tiket/${id}`);
}
