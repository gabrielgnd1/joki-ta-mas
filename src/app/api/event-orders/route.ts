import { NextRequest, NextResponse } from "next/server";
import {
  createEventOrder,
  EventOrderError,
} from "@/lib/event";
import { getSettings } from "@/lib/settings";
import { eventOrderInputSchema } from "@/lib/validation";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const settings = await getSettings();
  if (settings.orders_open !== "1") {
    return NextResponse.json(
      { ok: false, error: "Pemesanan sedang ditutup." },
      { status: 403 },
    );
  }

  const ip = clientIp(request.headers);
  const limit = rateLimit(`event-order:${ip}`, 8, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    const raw = await request.text();
    body = JSON.parse(raw);
  } catch (error) {
    console.error("event-orders body parse failed", error);
    return NextResponse.json(
      { ok: false, error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = eventOrderInputSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      {
        ok: false,
        error: first
          ? `${first.path.join(".") || "Data"}: ${first.message}`
          : "Data pesanan tidak valid.",
      },
      { status: 400 },
    );
  }

  if (parsed.data.website) {
    return NextResponse.json(
      { ok: false, error: "Permintaan ditolak." },
      { status: 400 },
    );
  }

  try {
    const result = await createEventOrder(parsed.data);
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    if (error instanceof EventOrderError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 400 },
      );
    }
    console.error("createEventOrder failed", error);
    return NextResponse.json(
      { ok: false, error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
