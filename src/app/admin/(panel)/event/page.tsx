import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getActiveEvent, getEventSections } from "@/lib/event";
import { formatRupiah } from "@/lib/format";
import {
  saveEventAction,
  saveEventSectionsAction,
} from "@/app/actions/admin";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  saved?: string | string[];
  error?: string | string[];
}>;

function param(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function AdminEventPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireAdmin();
  const params = await searchParams;
  const saved = param(params.saved) === "1";
  const hasError = param(params.error) === "invalid";

  const event = await getActiveEvent();
  if (!event) {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-extrabold text-slate-900">
          Belum ada event aktif
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Event awal seharusnya dibuat otomatis saat aplikasi pertama kali
          jalan. Coba restart server atau periksa koneksi database.
        </p>
      </div>
    );
  }

  const sections = await getEventSections(event.id);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Event &amp; Kategori
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Perubahan langsung tampil di halaman utama — tidak perlu deploy.
          </p>
        </div>
        <Link href="/" className="btn-secondary btn-sm" target="_blank">
          Lihat halaman
        </Link>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
          ✅ Perubahan tersimpan dan sudah berlaku di halaman utama.
        </div>
      )}
      {hasError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          ⚠️ Data tidak valid. Periksa nama, tanggal, dan angka harga/fee.
        </div>
      )}

      <form action={saveEventAction} className="card space-y-4 p-5">
        <h2 className="section-title">Informasi Event</h2>
        <input type="hidden" name="eventId" value={event.id} />
        <div>
          <label className="label" htmlFor="name">
            Nama Event
          </label>
          <input
            id="name"
            name="name"
            defaultValue={event.name}
            className="input"
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="venue">
              Venue
            </label>
            <input
              id="venue"
              name="venue"
              defaultValue={event.venue}
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="show_at">
              Tanggal &amp; Jam (WIB)
            </label>
            <input
              id="show_at"
              type="datetime-local"
              name="show_at"
              defaultValue={event.showAt.slice(0, 16)}
              className="input"
            />
          </div>
        </div>
        <div className="sm:max-w-48">
          <label className="label" htmlFor="max_tickets">
            Maks. Tiket / Pesanan
          </label>
          <input
            id="max_tickets"
            type="number"
            name="max_tickets"
            min={1}
            max={4}
            defaultValue={event.maxTickets}
            className="input"
          />
          <p className="hint">Dibatasi 1–4 tiket per NIK untuk event ini.</p>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn-primary">
            Simpan Info Event
          </button>
        </div>
      </form>

      <form action={saveEventSectionsAction} className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title border-0 pb-0">
              Kategori &amp; Harga
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Harga tiket dan fee joki ditampilkan terpisah ke pembeli.
            </p>
          </div>
          <button type="submit" className="btn-primary btn-sm">
            Simpan Kategori
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-[11px] font-bold tracking-wide text-slate-400 uppercase">
                <th className="py-2 pr-3">Kategori</th>
                <th className="px-2 py-2 text-right">Harga Tiket</th>
                <th className="px-2 py-2 text-right">Fee Joki / Tiket</th>
                <th className="px-2 py-2 text-right">Total / Tiket</th>
                <th className="px-2 py-2 text-center">Buka</th>
              </tr>
            </thead>
            <tbody>
              {sections.map((section) => (
                <tr
                  key={section.id}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="py-2 pr-3 font-bold text-slate-800">
                    {section.code}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input
                      type="number"
                      name={`price:${section.id}`}
                      min={0}
                      max={20_000_000}
                      step={1000}
                      defaultValue={section.price}
                      aria-label={`Harga tiket ${section.code}`}
                      className="input w-32 text-right font-semibold"
                    />
                  </td>
                  <td className="px-2 py-2 text-right">
                    <input
                      type="number"
                      name={`fee:${section.id}`}
                      min={0}
                      max={20_000_000}
                      step={1000}
                      defaultValue={section.jokiFee}
                      aria-label={`Fee joki ${section.code}`}
                      className="input w-28 text-right font-semibold"
                    />
                  </td>
                  <td className="px-2 py-2 text-right font-semibold text-slate-700">
                    {formatRupiah(section.price + section.jokiFee)}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      name={`open:${section.id}`}
                      defaultChecked={section.isOpen}
                      aria-label={`Buka kategori ${section.code}`}
                      className="h-4 w-4 accent-rose-600"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500">
          Harga lama tidak berubah untuk pesanan yang sudah masuk — panel
          menyimpan nilai saat pesanan dibuat.
        </p>
      </form>
    </div>
  );
}
