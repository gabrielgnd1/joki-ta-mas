"use client";

import { useMemo, useState } from "react";
import { formatRupiah } from "@/lib/format";
import { buildEventOrderWhatsAppUrl } from "@/lib/event-wa";
import type { EventInfo, EventSection } from "@/lib/event";

type Props = {
  event: EventInfo;
  sections: EventSection[];
  waNumber: string;
  waNumber2: string;
  ordersOpen: boolean;
  qrisImage: string;
  successNote: string;
  announcement: string;
};

const SECTION_COLORS: Record<string, string> = {
  VIP: "#ef4a2f",
  "CAT 1": "#38bdf8",
  "CAT 2": "#f2e64a",
  "CAT 3": "#67c94d",
  "CAT 4": "#d05cdb",
  "CAT 5": "#f3a13c",
};

function colorFor(code: string): string {
  return SECTION_COLORS[code.toUpperCase().replace(/\s+/g, " ")] || "#94a3b8";
}

const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function eventDateParts(iso: string): {
  day: string;
  month: string;
  year: string;
  time: string;
} {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { day: "-", month: "", year: "", time: "" };
  }
  // Tanggal ditulis apa adanya dari poster (WIB), tanpa konversi zona.
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (match && iso.includes("+07:00")) {
    return {
      day: match[3],
      month: MONTHS[Number(match[2]) - 1] || "",
      year: match[1],
      time: `${match[4]}.${match[5]} WIB`,
    };
  }
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: MONTHS[date.getMonth()] || "",
    year: String(date.getFullYear()),
    time: new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date),
  };
}

export function EventOrderForm({
  event,
  sections,
  waNumber,
  waNumber2,
  ordersOpen,
  qrisImage,
  successNote,
  announcement,
}: Props) {
  const openSections = sections.filter((section) => section.isOpen);
  const [sectionCode, setSectionCode] = useState(
    openSections[0]?.code ?? sections[0]?.code ?? "",
  );
  const [qty, setQty] = useState(1);

  const [fullName, setFullName] = useState("");
  const [nik, setNik] = useState("");
  const [gender, setGender] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [xUsername, setXUsername] = useState("");
  const [note, setNote] = useState("");

  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{
    code: string;
    waUrl: string;
    total: number;
    ticketSubtotal: number;
    jokiFee: number;
    sectionCode: string;
    qty: number;
  } | null>(null);

  const selected = useMemo(
    () => sections.find((section) => section.code === sectionCode) ?? null,
    [sectionCode, sections],
  );

  const maxTickets = Math.max(1, Math.min(4, event.maxTickets || 4));
  const safeQty = Math.min(maxTickets, Math.max(1, qty || 1));

  const ticketSubtotal = (selected?.price ?? 0) * safeQty;
  const jokiFee = (selected?.jokiFee ?? 0) * safeQty;
  const grandTotal = ticketSubtotal + jokiFee;

  const date = eventDateParts(event.showAt);

  function pickSection(code: string) {
    const match = sections.find((section) => section.code === code);
    if (!match || !match.isOpen) return;
    setSectionCode(code);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");

    if (!selected) {
      setFormError("Pilih kategori tiket terlebih dahulu.");
      return;
    }
    if (!fullName.trim() || fullName.trim().length < 3) {
      setFormError("Nama pemesan minimal 3 karakter.");
      return;
    }
    if (!/^\d{16}$/.test(nik.trim())) {
      setFormError("NIK harus 16 digit angka.");
      return;
    }
    if (!birthDate) {
      setFormError("Tanggal lahir wajib diisi.");
      return;
    }
    if (!gender) {
      setFormError("Pilih jenis kelamin.");
      return;
    }
    if (!email.trim()) {
      setFormError("Email wajib diisi.");
      return;
    }
    if (whatsapp.replace(/\D/g, "").length < 9) {
      setFormError("Nomor WhatsApp tidak valid.");
      return;
    }

    const waWindow = window.open("about:blank", "_blank");
    setSubmitting(true);

    try {
      const res = await fetch("/api/event-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sectionCode: selected.code,
          qty: safeQty,
          fullName: fullName.trim(),
          nik: nik.trim(),
          gender,
          birthDate,
          email: email.trim(),
          whatsapp: whatsapp.trim(),
          xUsername: xUsername.trim().replace(/^@+/, ""),
          note: note.trim(),
          website: "",
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            error?: string;
            code?: string;
            sectionCode?: string;
            qty?: number;
            ticketSubtotal?: number;
            jokiFee?: number;
            total?: number;
          }
        | null;

      if (!res.ok || !data?.ok || !data.code) {
        setFormError(data?.error || "Gagal mengirim pesanan. Coba lagi.");
        waWindow?.close();
        return;
      }

      const waUrl = buildEventOrderWhatsAppUrl({
        phoneNumber: waNumber,
        orderCode: data.code,
        eventName: event.name,
        sectionCode: data.sectionCode ?? selected.code,
        qty: data.qty ?? safeQty,
        sectionPrice: selected.price,
        ticketSubtotal: data.ticketSubtotal ?? ticketSubtotal,
        jokiFee: data.jokiFee ?? jokiFee,
        total: data.total ?? grandTotal,
        fullName: fullName.trim(),
        nik: nik.trim(),
        gender,
        birthDate,
        email: email.trim(),
        whatsapp: whatsapp.trim(),
        xUsername: xUsername.trim().replace(/^@+/, ""),
        note: note.trim(),
      });

      if (waWindow) waWindow.location.href = waUrl;
      else window.open(waUrl, "_blank");

      setSuccess({
        code: data.code,
        waUrl,
        total: data.total ?? grandTotal,
        ticketSubtotal: data.ticketSubtotal ?? ticketSubtotal,
        jokiFee: data.jokiFee ?? jokiFee,
        sectionCode: data.sectionCode ?? selected.code,
        qty: data.qty ?? safeQty,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setFormError(
        "Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.",
      );
      waWindow?.close();
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setSuccess(null);
    setFullName("");
    setNik("");
    setGender("");
    setBirthDate("");
    setEmail("");
    setWhatsapp("");
    setXUsername("");
    setNote("");
    setQty(1);
    setFormError("");
  }

  if (success) {
    return (
      <div className="sc-page">
        <div className="sc-shell">
          <div className="sc-success">
            <div className="sc-success-check">✓</div>
            <p className="sc-success-kicker">Pesanan tercatat</p>
            <h1 className="sc-success-title">Sampai jumpa di Silent City!</h1>
            <p className="sc-success-text">
              Tunjukkan kode ini ke admin saat mengirim bukti pembayaran.
            </p>
            <div className="sc-code">{success.code}</div>

            <div className="sc-summary sc-summary-light">
              <div className="sc-summary-row">
                <span>Kategori</span>
                <strong>{success.sectionCode}</strong>
              </div>
              <div className="sc-summary-row">
                <span>Jumlah</span>
                <strong>{success.qty} tiket</strong>
              </div>
              <div className="sc-summary-row">
                <span>Harga tiket</span>
                <strong>{formatRupiah(success.ticketSubtotal)}</strong>
              </div>
              <div className="sc-summary-row">
                <span>Fee joki</span>
                <strong>{formatRupiah(success.jokiFee)}</strong>
              </div>
              <div className="sc-summary-total">
                <span>Total bayar</span>
                <span>{formatRupiah(success.total)}</span>
              </div>
            </div>

            <div className="sc-qris">
              <p className="sc-qris-title">Bayar dengan QRIS</p>
              <img
                src={qrisImage}
                alt="Kode QRIS pembayaran"
                className="sc-qris-image"
              />
              <p className="sc-qris-note">
                Scan pakai m-banking / e-wallet apa pun yang mendukung QRIS.
                Nominal harus sama dengan total di atas.
              </p>
            </div>

            <p className="sc-success-note">{successNote}</p>

            <a
              href={success.waUrl}
              target="_blank"
              rel="noreferrer"
              className="sc-btn sc-btn-wa"
            >
              Kirim Bukti ke WhatsApp Admin
            </a>
            {waNumber2 && waNumber2 !== waNumber && (
              <a
                href={`https://wa.me/${waNumber2.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="sc-btn sc-btn-ghost"
              >
                Nomor cadangan
              </a>
            )}
            <button type="button" onClick={resetForm} className="sc-btn sc-btn-ghost">
              Pesan tiket lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sc-page">
      {announcement && (
        <div className="sc-announce">📣 {announcement}</div>
      )}

      <header className="sc-hero">
        <div className="sc-hero-grain" aria-hidden="true" />
        <div className="sc-hero-inner">
          <p className="sc-kicker">EXO-KASE Fancon Tour</p>
          <h1 className="sc-title">
            <span>Silent</span>
            <span>City</span>
          </h1>
          <p className="sc-subtitle">in Jakarta</p>
          <div className="sc-meta">
            <span className="sc-meta-item">
              <strong>
                {date.day} {date.month} {date.year}
              </strong>
              <em>{date.time}</em>
            </span>
            <span className="sc-meta-dot" aria-hidden="true" />
            <span className="sc-meta-item">
              <strong>{event.venue}</strong>
              <em>Seated concert</em>
            </span>
          </div>
          <div className="sc-hero-actions">
            <a href="#pesan" className="sc-btn sc-btn-primary">
              Pesan Tiket
            </a>
            <a href="#kategori" className="sc-btn sc-btn-outline">
              Lihat Kategori
            </a>
          </div>
        </div>

        <div className="sc-skyline" aria-hidden="true">
          <div className="sc-haze" />
          <svg viewBox="0 0 1200 260" preserveAspectRatio="none" role="presentation">
            <defs>
              <linearGradient id="scSkyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ff7a4d" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#7a1f12" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <g fill="url(#scSkyGrad)">
              <rect x="10" y="150" width="46" height="110" />
              <rect x="66" y="110" width="34" height="150" />
              <rect x="108" y="170" width="58" height="90" />
              <rect x="176" y="80" width="40" height="180" />
              <rect x="224" y="140" width="72" height="120" />
              <rect x="306" y="60" width="30" height="200" />
              <rect x="344" y="120" width="60" height="140" />
              <rect x="414" y="170" width="48" height="90" />
              <rect x="470" y="40" width="26" height="220" />
              <rect x="504" y="100" width="70" height="160" />
              <rect x="584" y="150" width="44" height="110" />
              <rect x="636" y="70" width="34" height="190" />
              <rect x="678" y="130" width="64" height="130" />
              <rect x="752" y="30" width="22" height="230" />
              <rect x="782" y="110" width="58" height="150" />
              <rect x="848" y="160" width="52" height="100" />
              <rect x="908" y="90" width="36" height="170" />
              <rect x="952" y="140" width="70" height="120" />
              <rect x="1030" y="60" width="28" height="200" />
              <rect x="1066" y="125" width="60" height="135" />
              <rect x="1134" y="175" width="56" height="85" />
              <polygon points="286,60 296,0 306,60" />
              <polygon points="758,30 763,0 768,30" />
              <polygon points="1037,60 1044,0 1051,60" />
              <polygon points="176,80 196,20 216,80" />
            </g>
          </svg>
        </div>
      </header>

      <main className="sc-main">
        <section className="sc-steps">
          {[
            ["01", "Pilih kategori", "Tentukan area duduk dan jumlah tiket."],
            ["02", "Isi data", "Data pemesan harus sesuai identitas asli."],
            ["03", "Bayar QRIS", "Scan QRIS sesuai total tagihan."],
            ["04", "Kirim bukti", "Kirim bukti ke WhatsApp admin."],
          ].map(([step, title, text]) => (
            <div key={step} className="sc-step">
              <span className="sc-step-num">{step}</span>
              <div>
                <strong>{title}</strong>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </section>

        {!ordersOpen && (
          <div className="sc-warning">
            Pemesanan sedang ditutup oleh admin. Silakan coba lagi nanti.
          </div>
        )}

        <section id="kategori" className="sc-block">
          <div className="sc-block-head">
            <p className="sc-eyebrow">01 · Kategori</p>
            <h2 className="sc-block-title">Pilih area dudukmu</h2>
            <p className="sc-block-desc">
              Harga tiket dan fee joki dihitung terpisah. Semua kategori terbuka.
            </p>
          </div>

          <div className="sc-picker">
            <div className="sc-map-card">
              <SeatMap
                sections={sections}
                selected={sectionCode}
                onPick={pickSection}
              />
              <p className="sc-map-hint">
                Klik area pada peta atau kartu kategori di samping.
              </p>
            </div>

            <div className="sc-cards">
              {sections.map((section) => {
                const active = section.code === sectionCode;
                const color = colorFor(section.code);
                return (
                  <button
                    key={section.code}
                    type="button"
                    onClick={() => pickSection(section.code)}
                    disabled={!section.isOpen}
                    aria-pressed={active}
                    className={`sc-card${active ? " is-active" : ""}${
                      section.isOpen ? "" : " is-closed"
                    }`}
                    style={{ ["--sc-accent" as string]: color }}
                  >
                    <span className="sc-card-top">
                      <span className="sc-chip" />
                      <span className="sc-card-name">{section.code}</span>
                      {!section.isOpen && (
                        <span className="sc-card-closed">Tutup</span>
                      )}
                    </span>
                    <span className="sc-card-price">
                      {formatRupiah(section.price)}
                    </span>
                    <span className="sc-card-fee">
                      + fee joki {formatRupiah(section.jokiFee)}
                    </span>
                    <span className="sc-card-total">
                      {formatRupiah(section.price + section.jokiFee)} / tiket
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section id="pesan" className="sc-block">
          <div className="sc-block-head">
            <p className="sc-eyebrow">02 · Data pemesan</p>
            <h2 className="sc-block-title">Lengkapi pesanan</h2>
            <p className="sc-block-desc">
              Maksimal {maxTickets} tiket per pesanan. Satu NIK hanya bisa
              memesan total {maxTickets} tiket untuk event ini.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="sc-form" noValidate>
            <div className="sc-form-grid">
              <div className="sc-form-main">
                <div className="sc-field">
                  <span className="sc-label">Kategori terpilih</span>
                  <div className="sc-selected">
                    <span
                      className="sc-chip"
                      style={{ background: colorFor(sectionCode) }}
                    />
                    <strong>{sectionCode || "—"}</strong>
                    <span>
                      {selected
                        ? `${formatRupiah(selected.price)} + ${formatRupiah(
                            selected.jokiFee,
                          )} fee`
                        : "Pilih kategori"}
                    </span>
                  </div>
                </div>

                <div className="sc-field">
                  <span className="sc-label">Jumlah tiket</span>
                  <div className="sc-qty">
                    <button
                      type="button"
                      onClick={() => setQty((value) => Math.max(1, value - 1))}
                      aria-label="Kurangi tiket"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={maxTickets}
                      value={safeQty}
                      onChange={(e) =>
                        setQty(
                          Math.min(
                            maxTickets,
                            Math.max(1, parseInt(e.target.value, 10) || 1),
                          ),
                        )
                      }
                      aria-label="Jumlah tiket"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setQty((value) => Math.min(maxTickets, value + 1))
                      }
                      aria-label="Tambah tiket"
                    >
                      +
                    </button>
                    <span className="sc-qty-hint">maks. {maxTickets}</span>
                  </div>
                </div>

                <div className="sc-field">
                  <label className="sc-label" htmlFor="sc-name">
                    Nama lengkap sesuai identitas
                  </label>
                  <input
                    id="sc-name"
                    className="sc-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama sesuai KTP / paspor"
                    autoComplete="name"
                    required
                  />
                </div>

                <div className="sc-field-2">
                  <div className="sc-field">
                    <label className="sc-label" htmlFor="sc-nik">
                      NIK (16 digit)
                    </label>
                    <input
                      id="sc-nik"
                      className="sc-input"
                      value={nik}
                      onChange={(e) =>
                        setNik(e.target.value.replace(/\D/g, "").slice(0, 16))
                      }
                      placeholder="16 digit angka"
                      inputMode="numeric"
                      required
                    />
                  </div>
                  <div className="sc-field">
                    <label className="sc-label" htmlFor="sc-phone">
                      No. WhatsApp
                    </label>
                    <input
                      id="sc-phone"
                      className="sc-input"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                    />
                  </div>
                </div>

                <div className="sc-field-2">
                  <div className="sc-field">
                    <label className="sc-label" htmlFor="sc-birth">
                      Tanggal lahir
                    </label>
                    <input
                      id="sc-birth"
                      type="date"
                      className="sc-input"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      max={new Date().toISOString().slice(0, 10)}
                      autoComplete="bday"
                      required
                    />
                  </div>
                  <div className="sc-field">
                    <label className="sc-label" htmlFor="sc-gender">
                      Jenis kelamin
                    </label>
                    <select
                      id="sc-gender"
                      className="sc-input"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      required
                    >
                      <option value="">Pilih jenis kelamin</option>
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                </div>

                <div className="sc-field-2">
                  <div className="sc-field">
                    <label className="sc-label" htmlFor="sc-email">
                      Email
                    </label>
                    <input
                      id="sc-email"
                      type="email"
                      className="sc-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      autoComplete="email"
                      required
                    />
                  </div>
                  <div className="sc-field">
                    <label className="sc-label" htmlFor="sc-x">
                      Username X (opsional)
                    </label>
                    <input
                      id="sc-x"
                      className="sc-input"
                      value={xUsername}
                      onChange={(e) => setXUsername(e.target.value)}
                      placeholder="@username"
                    />
                  </div>
                </div>

                <div className="sc-field">
                  <label className="sc-label" htmlFor="sc-note">
                    Catatan (opsional)
                  </label>
                  <textarea
                    id="sc-note"
                    className="sc-input sc-textarea"
                    value={note}
                    onChange={(e) => setNote(e.target.value.slice(0, 300))}
                    placeholder="Contoh: request nomor kursi berdekatan"
                  />
                </div>
              </div>

              <aside className="sc-form-side">
                <div className="sc-summary">
                  <p className="sc-summary-title">Ringkasan</p>
                  <div className="sc-summary-row">
                    <span>
                      {sectionCode || "—"} × {safeQty}
                    </span>
                    <strong>{formatRupiah(ticketSubtotal)}</strong>
                  </div>
                  <div className="sc-summary-row">
                    <span>Fee joki</span>
                    <strong>{formatRupiah(jokiFee)}</strong>
                  </div>
                  <div className="sc-summary-total">
                    <span>Total bayar</span>
                    <span>{formatRupiah(grandTotal)}</span>
                  </div>
                  <p className="sc-summary-note">
                    Pembayaran via QRIS. Bukti dikirim ke WhatsApp admin untuk
                    verifikasi manual.
                  </p>
                </div>

                {formError && <div className="sc-error">{formError}</div>}

                <button
                  type="submit"
                  className="sc-btn sc-btn-primary sc-btn-block"
                  disabled={!ordersOpen || submitting || !selected}
                >
                  {submitting ? "Menyimpan pesanan..." : "Buat Pesanan"}
                </button>
                <p className="sc-fineprint">
                  Dengan memesan, kamu setuju data dipakai untuk keperluan tiket
                  dan verifikasi pembayaran.
                </p>
              </aside>
            </div>
          </form>
        </section>

        <section className="sc-info">
          <div className="sc-info-card">
            <h3>Syarat &amp; ketentuan</h3>
            <ul>
              <li>Event fully seated, nomor kursi ditentukan sistem promotor.</li>
              <li>Harga tiket belum termasuk pajak &amp; biaya kenyamanan promotor.</li>
              <li>Tiket yang sudah dibeli tidak dapat dibatalkan atau diuangkan.</li>
              <li>Data pemesan wajib sesuai identitas asli yang akan check-in.</li>
            </ul>
          </div>
          <div className="sc-info-card">
            <h3>Butuh bantuan?</h3>
            <p>
              Chat admin di WhatsApp{" "}
              <a href={`https://wa.me/${waNumber.replace(/\D/g, "")}`}>
                +{waNumber}
              </a>
              . Sertakan kode pesanan supaya cepat dicek.
            </p>
          </div>
        </section>
      </main>

      <footer className="sc-footer">
        <p>
          © {new Date().getFullYear()} Joki Ta Mas? · Fancon ticket service ·
          Bukan situs resmi promotor.
        </p>
      </footer>
    </div>
  );
}

function SeatMap({
  sections,
  selected,
  onPick,
}: {
  sections: EventSection[];
  selected: string;
  onPick: (code: string) => void;
}) {
  const has = (code: string) => sections.some((s) => s.code === code);
  const fill = (code: string) =>
    selected === code ? colorFor(code) : `${colorFor(code)}cc`;

  return (
    <svg viewBox="0 0 420 360" className="sc-map" role="img" aria-label="Peta area duduk">
      <rect x="150" y="8" width="120" height="26" rx="4" fill="#3f4a4d" />
      <text x="210" y="25" textAnchor="middle" fill="#cfd8dc" fontSize="11" fontWeight="700">
        STAGE
      </text>

      {has("VIP") && (
        <g onClick={() => onPick("VIP")} className="sc-zone">
          <rect x="130" y="46" width="160" height="62" rx="6" fill={fill("VIP")} />
          <text x="210" y="82" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="800">
            VIP
          </text>
        </g>
      )}

      {has("CAT 1") && (
        <>
          <g onClick={() => onPick("CAT 1")} className="sc-zone">
            <rect x="52" y="46" width="62" height="120" rx="6" fill={fill("CAT 1")} />
            <text x="83" y="100" textAnchor="middle" fill="#06222b" fontSize="10" fontWeight="800">
              CAT 1
            </text>
            <text x="83" y="114" textAnchor="middle" fill="#06222b" fontSize="8">
              FLOOR
            </text>
          </g>
          <g onClick={() => onPick("CAT 1")} className="sc-zone">
            <rect x="306" y="46" width="62" height="120" rx="6" fill={fill("CAT 1")} />
            <text x="337" y="100" textAnchor="middle" fill="#06222b" fontSize="10" fontWeight="800">
              CAT 1
            </text>
            <text x="337" y="114" textAnchor="middle" fill="#06222b" fontSize="8">
              FLOOR
            </text>
          </g>
          <g onClick={() => onPick("CAT 1")} className="sc-zone">
            <rect x="130" y="118" width="160" height="30" rx="6" fill={fill("CAT 1")} />
            <text x="210" y="138" textAnchor="middle" fill="#06222b" fontSize="10" fontWeight="800">
              CAT 1 FLOOR
            </text>
          </g>
          <g onClick={() => onPick("CAT 1")} className="sc-zone">
            <rect x="112" y="170" width="196" height="30" rx="6" fill={fill("CAT 1")} />
            <text x="210" y="190" textAnchor="middle" fill="#06222b" fontSize="10" fontWeight="800">
              CAT 1 TRIBUNA
            </text>
          </g>
        </>
      )}

      {[
        ["CAT 2", 212],
        ["CAT 3", 250],
        ["CAT 4", 288],
        ["CAT 5", 326],
      ].map(([code, y]) =>
        has(String(code)) ? (
          <g key={String(code)} onClick={() => onPick(String(code))} className="sc-zone">
            <rect
              x={92}
              y={Number(y)}
              width={236}
              height={28}
              rx={6}
              fill={fill(String(code))}
            />
            <text
              x={210}
              y={Number(y) + 18}
              textAnchor="middle"
              fill={colorFor(String(code)) === "#f2e64a" ? "#3a3400" : "#fff"}
              fontSize="10"
              fontWeight="800"
            >
              {code} TRIBUNA
            </text>
          </g>
        ) : null,
      )}

      <text x="210" y="352" textAnchor="middle" fill="#7b8b90" fontSize="9">
        Sketsa area — bukan denah berskala
      </text>
    </svg>
  );
}
