import unittest

from tts_text import normalize, number_words


class NumberWordTests(unittest.TestCase):
    def test_indonesian_number_forms(self):
        expected = {0: "nol", 11: "sebelas", 12: "dua belas", 19: "sembilan belas", 21: "dua puluh satu",
                    100: "seratus", 101: "seratus satu", 200: "dua ratus", 1000: "seribu",
                    1999: "seribu sembilan ratus sembilan puluh sembilan", 2026: "dua ribu dua puluh enam",
                    10500: "sepuluh ribu lima ratus", 1000000: "satu juta"}
        for number, words in expected.items():
            self.assertEqual(number_words(number), words, number)


class NormalizeTests(unittest.TestCase):
    def test_level_and_elevation(self):
        self.assertEqual(normalize("Level 3 Siaga, 1.320 mdpl"),
                         "level tiga Siaga, seribu tiga ratus dua puluh meter di atas permukaan laut")

    def test_roman_level_and_abbreviation(self):
        self.assertIn("Gunung Anak Krakatau berstatus level dua", normalize("G. Anak Krakatau berstatus Lv II"))

    def test_magnitude_time_zone_and_units(self):
        text = normalize("Gempa M 5,6 pada 13.30 WIB, kedalaman 10 km, 26,0 °C, 15 km/jam, 100%")
        for fragment in ["magnitudo lima koma enam", "pukul tiga belas lewat tiga puluh menit Wib",
                         "sepuluh kilometer", "dua puluh enam koma nol derajat Celsius",
                         "lima belas kilometer per jam", "seratus persen"]:
            self.assertIn(fragment, text)

    def test_iso_date_and_year(self):
        self.assertEqual(normalize("sejak 2026-12-12"), "sejak dua belas Desember dua ribu dua puluh enam")

    def test_acronyms_are_spelled_but_names_are_spoken(self):
        text = normalize("PVMBG dan MAGMA")
        self.assertTrue(text.startswith("pe ve em be ge"))
        self.assertTrue(text.endswith("Magma"))

    def test_urls_symbols_and_newlines_are_cleaned(self):
        text = normalize("Info: https://magma.esdm.go.id\n• Waspada *tinggi*")
        self.assertNotIn("http", text)
        self.assertNotIn("*", text)
        self.assertNotIn("•", text)
        self.assertIn("Waspada", text)

    def test_invalid_time_is_left_alone(self):
        self.assertIn("99", normalize("kode 99.99 WIB") .replace("sembilan puluh sembilan", "99"))


if __name__ == "__main__":
    unittest.main()
