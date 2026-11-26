import { formatRupiah, formatDate } from "./format";

/**
 * Pesan WhatsApp untuk pesanan tiket v3. Memakai nilai hasil hitung server
 * supaya angka di chat selalu sama dengan panel admin.
 */
export function buildEventOrderWhatsAppUrl({
  phoneNumber,
  orderCode,
  eventName,
  sectionCode,
  qty,
  sectionPrice,
  ticketSubtotal,
  jokiFee,
  total,
  fullName,
  nik,
  gender,
  birthDate,
  email,
  whatsapp,
  xUsername,
  note,
}: {
  phoneNumber: string;
  orderCode: string;
  eventName: string;
  sectionCode: string;
  qty: number;
  sectionPrice: number;
  ticketSubtotal: number;
  jokiFee: number;
  total: number;
  fullName: string;
  nik: string;
  gender: string;
  birthDate: string;
  email: string;
  whatsapp: string;
  xUsername: string;
  note: string;
}): string {
  const message = [
    `*PESANAN TIKET — ${eventName}*`,
    "================================",
    `*Kode Pesanan:* ${orderCode}`,
    `*Kategori:* ${sectionCode}`,
    `*Jumlah:* ${qty} tiket`,
    "",
    `*Harga Tiket:* ${formatRupiah(sectionPrice)} × ${qty} = ${formatRupiah(ticketSubtotal)}`,
    `*Fee Joki:* ${formatRupiah(jokiFee)}`,
    `*TOTAL BAYAR:* ${formatRupiah(total)}`,
    "================================",
    "",
    "*Data Pemesan*",
    `Nama: ${fullName}`,
    `NIK: ${nik}`,
    `Tanggal lahir: ${formatDate(birthDate)}`,
    `Jenis kelamin: ${gender}`,
    `Email: ${email}`,
    `WhatsApp: ${whatsapp}`,
    xUsername ? `X: @${xUsername.replace(/^@+/, "")}` : null,
    note ? `Catatan: ${note}` : null,
    "",
    "Saya sudah membuat pesanan di website dan akan mengirim bukti pembayaran QRIS di chat ini. Mohon dibantu verifikasinya. Terima kasih!",
  ]
    .filter((line) => line !== null)
    .join("\n");

  return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;
}
