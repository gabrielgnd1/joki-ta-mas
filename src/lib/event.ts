import "server-only";

import type { ResultSet } from "@libsql/client";
import { getDb } from "./db";
import { generateOrderCode } from "./password";
import type { EventOrderInput } from "./validation";
import type { OrderStatus } from "./types";

/** V3: pemesanan tiket konser (event aktif di tabel `events`). */

export type EventInfo = {
  id: number;
  name: string;
  venue: string;
  showAt: string;
  maxTickets: number;
  isActive: boolean;
};

export type EventSection = {
  id: number;
  code: string;
  price: number;
  jokiFee: number;
  isOpen: boolean;
  sort: number;
};

export type EventOrderRow = {
  id: number;
  code: string;
  event_id: number;
  event_name: string;
  show_at: string | null;
  ticket_type: string;
  section_code: string;
  section_price: number;
  qty: number;
  ticket_subtotal: number;
  joki_fee: number;
  total: number;
  backup_sections: string;
  full_name: string;
  x_username: string;
  email: string;
  whatsapp: string;
  nik: string;
  gender: string;
  birth_date: string;
  payment_method: string;
  note: string | null;
  status: OrderStatus;
  verified_by: string | null;
  verified_at: string | null;
  internal_note: string | null;
  created_at: string;
  updated_at: string;
};

export class EventOrderError extends Error {}

type RawEvent = {
  id: number;
  name: string;
  venue: string | null;
  show_at: string | null;
  max_tickets: number;
  is_active: number;
};

function rows<T>(result: ResultSet): T[] {
  return result.rows as unknown as T[];
}

function mapEvent(row: RawEvent): EventInfo {
  return {
    id: Number(row.id),
    name: row.name,
    venue: row.venue || "",
    showAt: row.show_at || "",
    maxTickets: Number(row.max_tickets || 4),
    isActive: Number(row.is_active) === 1,
  };
}

/** Event yang tampil di halaman utama: yang aktif, terbaru. */
export async function getActiveEvent(): Promise<EventInfo | null> {
  const db = await getDb();
  const result = await db.execute(
    "SELECT id, name, venue, show_at, max_tickets, is_active FROM events WHERE is_active = 1 ORDER BY id DESC LIMIT 1",
  );
  const row = rows<RawEvent>(result)[0];
  return row ? mapEvent(row) : null;
}

export async function getEventById(id: number): Promise<EventInfo | null> {
  const db = await getDb();
  const result = await db.execute({
    sql: "SELECT id, name, venue, show_at, max_tickets, is_active FROM events WHERE id = ?",
    args: [id],
  });
  const row = rows<RawEvent>(result)[0];
  return row ? mapEvent(row) : null;
}

export async function listEvents(): Promise<EventInfo[]> {
  const db = await getDb();
  const result = await db.execute(
    "SELECT id, name, venue, show_at, max_tickets, is_active FROM events ORDER BY is_active DESC, id DESC",
  );
  return rows<RawEvent>(result).map(mapEvent);
}

export async function getEventSections(eventId: number): Promise<EventSection[]> {
  const db = await getDb();
  const result = await db.execute({
    sql: "SELECT id, code, price, joki_fee, is_open, sort FROM sections WHERE event_id = ? ORDER BY sort ASC, id ASC",
    args: [eventId],
  });
  return rows<{
    id: number;
    code: string;
    price: number;
    joki_fee: number;
    is_open: number;
    sort: number;
  }>(result).map((row) => ({
    id: Number(row.id),
    code: row.code,
    price: Number(row.price),
    jokiFee: Number(row.joki_fee || 0),
    isOpen: Number(row.is_open) === 1,
    sort: Number(row.sort || 0),
  }));
}

export async function getEventBundle(): Promise<{
  event: EventInfo | null;
  sections: EventSection[];
}> {
  const event = await getActiveEvent();
  if (!event) return { event: null, sections: [] };
  return { event, sections: await getEventSections(event.id) };
}

/** Tiket yang sudah dipesan untuk satu NIK (selain yang dibatalkan). */
async function ticketsForNik(eventId: number, nik: string): Promise<number> {
  const db = await getDb();
  const result = await db.execute({
    sql: "SELECT COALESCE(SUM(qty), 0) AS total FROM orders WHERE event_id = ? AND nik = ? AND status <> 'cancelled'",
    args: [eventId, nik],
  });
  return Number(result.rows[0]?.total ?? 0);
}

/**
 * Simpan pesanan tiket. Harga & fee dihitung ulang dari database —
 * nilai dari client tidak pernah dipercaya.
 */
export async function createEventOrder(input: EventOrderInput): Promise<{
  code: string;
  eventName: string;
  sectionCode: string;
  qty: number;
  ticketSubtotal: number;
  jokiFee: number;
  total: number;
  sectionPrice: number;
  maxTickets: number;
}> {
  const event = await getActiveEvent();
  if (!event) {
    throw new EventOrderError("Belum ada event aktif. Hubungi admin.");
  }

  const sections = await getEventSections(event.id);
  const section = sections.find((item) => item.code === input.sectionCode);
  if (!section) {
    throw new EventOrderError(
      `Kategori "${input.sectionCode}" tidak tersedia untuk event ini.`,
    );
  }
  if (!section.isOpen) {
    throw new EventOrderError(
      `Kategori ${section.code} sedang ditutup. Pilih kategori lain.`,
    );
  }

  const maxTickets = Math.max(1, Math.min(4, event.maxTickets || 4));
  const qty = Math.trunc(input.qty);
  if (qty < 1 || qty > maxTickets) {
    throw new EventOrderError(
      `Jumlah tiket harus antara 1–${maxTickets} per pesanan.`,
    );
  }

  const already = await ticketsForNik(event.id, input.nik);
  if (already + qty > maxTickets) {
    const remaining = Math.max(0, maxTickets - already);
    throw new EventOrderError(
      remaining === 0
        ? `NIK ini sudah memesan ${already} tiket untuk event ini (batas ${maxTickets}).`
        : `NIK ini sudah memesan ${already} tiket. Sisa jatah: ${remaining} tiket.`,
    );
  }

  const ticketSubtotal = section.price * qty;
  const jokiFee = section.jokiFee * qty;
  const total = ticketSubtotal + jokiFee;

  const now = new Date().toISOString();
  const sql = `INSERT INTO orders (
    code, event_id, event_name, show_at, ticket_type, section_code, section_price,
    qty, ticket_subtotal, joki_fee, total, backup_sections,
    full_name, x_username, email, whatsapp, nik, gender, birth_date,
    payment_method, note, status, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?, 'QRIS', ?, 'pending', ?, ?)`;

  const db = await getDb();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateOrderCode("SC");
    try {
      await db.execute({
        sql,
        args: [
          code,
          event.id,
          event.name,
          event.showAt,
          section.code,
          section.code,
          section.price,
          qty,
          ticketSubtotal,
          jokiFee,
          total,
          input.fullName,
          input.xUsername,
          input.email,
          input.whatsapp,
          input.nik,
          input.gender,
          input.birthDate,
          input.note,
          now,
          now,
        ],
      });
      return {
        code,
        eventName: event.name,
        sectionCode: section.code,
        qty,
        ticketSubtotal,
        jokiFee,
        total,
        sectionPrice: section.price,
        maxTickets,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!message.includes("UNIQUE") || attempt === 4) throw error;
    }
  }

  throw new EventOrderError("Gagal membuat kode pesanan, silakan coba lagi.");
}

export async function listEventOrders(options: {
  q?: string;
  status?: string;
  limit?: number;
}): Promise<EventOrderRow[]> {
  const event = await getActiveEvent();
  if (!event) return [];

  const where: string[] = ["event_id = ?"];
  const params: Array<string | number> = [event.id];

  if (options.q) {
    where.push(
      "(code LIKE ? OR full_name LIKE ? OR email LIKE ? OR nik LIKE ? OR whatsapp LIKE ?)",
    );
    const term = `%${options.q}%`;
    params.push(term, term, term, term, term);
  }
  if (options.status && options.status !== "all") {
    where.push("status = ?");
    params.push(options.status);
  }

  const sql = `SELECT * FROM orders WHERE ${where.join(
    " AND ",
  )} ORDER BY created_at DESC LIMIT ?`;
  params.push(options.limit ?? 200);

  const db = await getDb();
  return rows<EventOrderRow>(await db.execute({ sql, args: params }));
}

export async function getEventOrderById(
  id: number,
): Promise<EventOrderRow | null> {
  const event = await getActiveEvent();
  if (!event) return null;

  const db = await getDb();
  const result = await db.execute({
    sql: "SELECT * FROM orders WHERE id = ? AND event_id = ?",
    args: [id, event.id],
  });
  return rows<EventOrderRow>(result)[0] ?? null;
}

export async function getEventStats(): Promise<{
  total: number;
  pending: number;
  review: number;
  verified: number;
  completed: number;
  cancelled: number;
  revenue: number;
  tickets: number;
}> {
  const empty = {
    total: 0,
    pending: 0,
    review: 0,
    verified: 0,
    completed: 0,
    cancelled: 0,
    revenue: 0,
    tickets: 0,
  };

  const event = await getActiveEvent();
  if (!event) return empty;

  const db = await getDb();
  const result = await db.execute({
    sql: "SELECT status, COUNT(*) AS c, COALESCE(SUM(total), 0) AS sum, COALESCE(SUM(qty), 0) AS tickets FROM orders WHERE event_id = ? GROUP BY status",
    args: [event.id],
  });

  const stats = { ...empty };

  for (const row of result.rows) {
    const count = Number(row.c ?? 0);
    const status = String(row.status);
    stats.total += count;
    stats.tickets += Number(row.tickets ?? 0);
    if (status in stats) {
      stats[status as keyof typeof stats] += count;
    }
    if (status === "verified" || status === "completed") {
      stats.revenue += Number(row.sum ?? 0);
    }
  }
  return stats;
}
