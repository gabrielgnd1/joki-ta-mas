import { z } from "zod";

/** Input form order baru (multi-member 2S / MnG). Harga dihitung di server. */
export const jokiOrderInputSchema = z.object({
  items: z
    .array(
      z.object({
        serviceType: z.enum(["2S", "MnG"]),
        team: z.string().trim().min(1).max(40),
        nickname: z.string().trim().min(1).max(40),
        qty: z.coerce.number().int().min(1).max(20),
        sessionNote: z.string().trim().max(120).default(""),
      }),
    )
    .min(1, "Tambahkan minimal 1 member.")
    .max(30),
  customerName: z.string().trim().min(3).max(120),
  accountType: z.enum(["OFC", "Non-OFC"]),
  jktEmail: z.string().trim().email().max(160),
  jktPassword: z.string().min(1).max(200),
  website: z.string().max(0).optional().default(""),
});

export type JokiOrderInput = z.infer<typeof jokiOrderInputSchema>;

/** Input form tiket konser (v3). Harga & fee dihitung di server. */
export const eventOrderInputSchema = z.object({
  sectionCode: z.string().trim().min(1).max(20),
  qty: z.coerce.number().int().min(1).max(4),
  fullName: z.string().trim().min(3, "Nama minimal 3 karakter.").max(120),
  nik: z
    .string()
    .trim()
    .regex(/^\d{16}$/, "NIK harus 16 digit angka."),
  gender: z.enum(["Laki-laki", "Perempuan"], {
    message: "Pilih jenis kelamin.",
  }),
  birthDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal lahir tidak valid.")
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) return false;
      // tolak tanggal yang tidak ada (mis. 2025-02-30) dan tanggal masa depan
      if (date.toISOString().slice(0, 10) !== value) return false;
      return date.getTime() <= Date.now();
    }, "Tanggal lahir tidak valid."),
  email: z.string().trim().email("Email tidak valid.").max(160),
  whatsapp: z
    .string()
    .trim()
    .transform((value) => value.replace(/[^0-9]/g, ""))
    .refine((value) => value.length >= 9 && value.length <= 15, {
      message: "Nomor WhatsApp tidak valid.",
    }),
  xUsername: z.string().trim().max(40).default(""),
  note: z.string().trim().max(300).default(""),
  website: z.string().max(0).optional().default(""),
});

export type EventOrderInput = z.infer<typeof eventOrderInputSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});
