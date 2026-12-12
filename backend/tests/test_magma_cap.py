import unittest

from magma_cap import parse_cap_ven


class CapTests(unittest.TestCase):
    def test_ven_keeps_official_status_and_recommendation(self):
        xml = b'''<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
          <identifier>00000000-0000-0000-0000-000000000001</identifier>
          <status>Actual</status><info><event>Volcanic Eruption</event>
          <expires>2099-01-01T00:00:00+07:00</expires>
          <instruction>Official recommendation</instruction>
          <parameter><valueName>ash_height_m</valueName><value>500</value></parameter>
          </info></alert>'''
        result = parse_cap_ven(xml)
        self.assertEqual(result["status"], "Actual")
        self.assertEqual(result["recommendation"], "Official recommendation")
        self.assertEqual(result["parameters"]["ash_height_m"], "500")


if __name__ == "__main__":
    unittest.main()
