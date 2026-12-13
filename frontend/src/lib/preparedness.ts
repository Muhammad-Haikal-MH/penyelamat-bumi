import type { MagmaEnvelope, MagmaMyLocationData } from "../services/magma.ts";

export function locationPreparedness(report: MagmaEnvelope<MagmaMyLocationData>) {
  const { data, stale } = report;
  if (!data || stale) return [];

  const tips: string[] = [];
  if (data.volcano?.namobj?.trim()) {
    tips.push("Gunung api: cek rekomendasi PVMBG terbaru untuk gunung yang tercantum dan patuhi pembatasan area yang diumumkan.");
  }
  if (data.earthquake?.kelas?.trim()) {
    tips.push("Gempa bumi: siapkan tempat berlindung dari benda jatuh. Saat terasa guncangan, merunduk, lindungi kepala dan leher, lalu berpegangan sampai guncangan berhenti.");
  }
  if (data.tsunami?.kelas?.trim()) {
    tips.push("Tsunami: kenali jalur dan titik evakuasi yang ditetapkan pemerintah daerah. Pantau peringatan resmi BMKG dan arahan BPBD.");
  }
  if (data.ground_movement?.unsur?.trim()) {
    tips.push("Gerakan tanah: kenali tanda seperti retakan baru atau lereng yang mulai runtuh dan laporkan ke BPBD setempat.");
  }
  return tips;
}
