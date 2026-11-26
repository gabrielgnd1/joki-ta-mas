import Link from "next/link";
import { EventOrderForm } from "@/components/event-order-form";
import { getEventBundle } from "@/lib/event";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ event, sections }, settings] = await Promise.all([
    getEventBundle(),
    getSettings(),
  ]);

  const waNumber = settings.wa_number.replace(/[^0-9]/g, "");
  const waNumber2 = (settings.wa_number_2 || "").replace(/[^0-9]/g, "");

  if (!event) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07181c] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-white/10 bg-white/5 p-8 text-white">
          <h1 className="text-xl font-extrabold">Belum ada event aktif</h1>
          <p className="mt-2 text-sm text-white/60">
            Admin belum membuka event. Silakan kembali lagi nanti.
          </p>
          <Link
            href="/admin"
            className="mt-5 inline-block rounded-xl bg-[#ff5a3c] px-4 py-2.5 text-sm font-bold text-white"
          >
            Masuk Panel Admin
          </Link>
        </div>
      </div>
    );
  }

  return (
    <EventOrderForm
      event={event}
      sections={sections}
      waNumber={waNumber}
      waNumber2={waNumber2}
      ordersOpen={settings.orders_open === "1"}
      qrisImage={settings.qris_image || "/qris.jpg"}
      successNote={settings.event_success_note || ""}
      announcement={settings.announcement || ""}
    />
  );
}
