/**
 * Rule-based preparedness guidance keyed on the OFFICIAL MAGMA activity level.
 *
 * Nothing here predicts an eruption date. Guidance escalates only with the level
 * that PVMBG publishes, and always defers to the official recommendation text.
 * The levels and the general content follow the Indonesian alert-level scheme
 * (Normal, Waspada, Siaga, Awas) used by PVMBG; specific exclusion radii always
 * come from the official report, never from this file.
 */

export interface PreparednessPlan {
  level: 1 | 2 | 3 | 4;
  levelName: string;
  residents: string[];
  government: string[];
}

const LEVEL_NAMES = ["", "Normal", "Waspada", "Siaga", "Awas"] as const;

const RESIDENTS: Record<1 | 2 | 3 | 4, string[]> = {
  1: [
    "Kenali kawasan rawan bencana (KRB) dan jalur evakuasi di desa Anda dari BPBD setempat.",
    "Siapkan tas siaga: dokumen penting, obat, masker, senter, air minum, dan pakaian ganti.",
  ],
  2: [
    "Patuhi larangan memasuki radius yang disebut dalam rekomendasi resmi PVMBG.",
    "Pastikan tas siaga siap dibawa dan pahami titik kumpul desa.",
    "Pantau informasi resmi PVMBG dan BPBD; jangan mudah percaya kabar yang belum jelas sumbernya.",
  ],
  3: [
    "Jauhi radius dan sektor yang dilarang dalam rekomendasi resmi, termasuk lembah sungai yang berhulu di gunung tersebut karena bisa dilalui lahar.",
    "Siapkan masker dan pelindung mata untuk hujan abu, serta tutup tempat penampungan air.",
    "Pastikan anak, lansia, penyandang disabilitas, dan ternak sudah punya rencana pengungsian.",
    "Ikuti arahan BPBD bila diminta mengungsi; jangan menunggu kondisi memburuk.",
  ],
  4: [
    "Segera ikuti perintah evakuasi BPBD dan aparat setempat menuju tempat pengungsian yang ditetapkan.",
    "Jangan kembali ke kawasan terlarang untuk mengambil barang atau ternak sampai dinyatakan aman oleh otoritas.",
    "Gunakan masker dan lindungi mata dari abu; hindari lembah sungai berhulu di gunung karena ancaman lahar.",
  ],
};

const GOVERNMENT: Record<1 | 2 | 3 | 4, string[]> = {
  1: [
    "Perbarui peta KRB, jalur evakuasi, dan rambu, lalu sosialisasikan ke desa di sekitar gunung.",
    "Uji sistem peringatan dini dan lakukan latihan evakuasi berkala.",
  ],
  2: [
    "Sebarkan rekomendasi resmi PVMBG ke desa terdampak dan pastikan larangan radius dipatuhi.",
    "Periksa kesiapan tempat pengungsian, logistik, dan kendaraan evakuasi.",
    "Koordinasikan pos pengamatan PVMBG, BPBD, TNI/Polri, dan pemerintah desa.",
  ],
  3: [
    "Siagakan tim evakuasi dan kendaraan; data warga rentan (lansia, difabel, ibu hamil, anak) per desa.",
    "Siapkan masker, air bersih, dan fasilitas kesehatan untuk dampak abu; koordinasi dengan otoritas penerbangan untuk abu vulkanik.",
    "Pantau dan amankan sungai-sungai berhulu di gunung terhadap lahar, termasuk penutupan jembatan atau jalan bila perlu.",
  ],
  4: [
    "Laksanakan evakuasi menyeluruh di kawasan sesuai rekomendasi PVMBG dan tutup akses ke kawasan terlarang.",
    "Kelola pengungsian: pendataan, layanan kesehatan, sanitasi, dan dukungan bagi kelompok rentan.",
    "Pastikan informasi satu pintu melalui kanal resmi untuk mencegah hoaks dan kepanikan.",
  ],
};

export function volcanoPreparedness(officialLevel: number): PreparednessPlan | null {
  if (![1, 2, 3, 4].includes(officialLevel)) return null;
  const level = officialLevel as 1 | 2 | 3 | 4;
  return { level, levelName: LEVEL_NAMES[level], residents: RESIDENTS[level], government: GOVERNMENT[level] };
}
