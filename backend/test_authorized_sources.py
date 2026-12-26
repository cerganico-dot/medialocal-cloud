import unittest
from authorized_sources import authorized_source

class AuthorizedSourcesTest(unittest.TestCase):
    def test_unknown(self):
        self.assertIsNone(authorized_source("abcdefghijk", {}))
    def test_authorized_mp4(self):
        self.assertEqual(authorized_source("abcdefghijk", {"abcdefghijk":"https://example.org/owned.mp4"}), {"url":"https://example.org/owned.mp4","type":"mp4"})
    def test_authorized_hls(self):
        self.assertEqual(authorized_source("abcdefghijk", {"abcdefghijk":"https://example.org/live.m3u8"}), {"url":"https://example.org/live.m3u8","type":"hls"})
    def test_reject_youtube_and_invalid(self):
        for url in ("https://googlevideo.com/x.mp4","https://youtube.com/x.mp4","http://example.org/owned.mp4","https://user:pass@example.org/owned.mp4","https://example.org/watch"):
            self.assertIsNone(authorized_source("abcdefghijk", {"abcdefghijk":url}))
if __name__ == "__main__":
    unittest.main()
