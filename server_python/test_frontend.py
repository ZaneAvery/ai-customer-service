"""Offline checks for the shared website/API server (no cloud credentials)."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from fastapi import FastAPI
from fastapi.testclient import TestClient
from frontend import FrontendFiles


class FrontendTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.build = Path(self.temp.name) / "build"
        self.app = FastAPI()

        @self.app.post("/getVoiceConfig")
        async def config():
            return {"test": "api"}

        self.app.mount("/", FrontendFiles(self.build))
        self.client = TestClient(self.app)
        self.addCleanup(self.client.close)

    def compile_fixture(self):
        (self.build / "static/js").mkdir(parents=True)
        (self.build / "index.html").write_text("<html>test-app</html>", encoding="utf-8")
        (self.build / "static/js/main.js").write_text("window.test=true;", encoding="utf-8")

    def test_missing_build_does_not_disable_api(self):
        self.assertEqual(self.client.get("/").status_code, 503)
        self.assertEqual(self.client.post("/getVoiceConfig").json(), {"test": "api"})
        self.assertEqual(self.client.get("/docs").status_code, 200)
        self.compile_fixture()
        self.assertEqual(self.client.get("/").status_code, 200)

    def test_home_assets_and_navigation(self):
        self.compile_fixture()
        for route in ["/", "/index.html", "/room/example"]:
            response = self.client.get(route, headers={"Accept": "text/html"})
            self.assertEqual(response.status_code, 200)
            self.assertIn("test-app", response.text)
            self.assertEqual(response.headers["cache-control"], "no-cache")
        self.assertIn("window.test", self.client.get("/static/js/main.js").text)
        self.assertEqual(self.client.head("/").content, b"")
        self.assertEqual(self.client.post("/getVoiceConfig").json(), {"test": "api"})

    def test_missing_resources_are_not_html_success(self):
        self.compile_fixture()
        for route in ["/static/js/missing.js", "/static/missing", "/missing.json", "/api/missing", "/docs/missing"]:
            self.assertEqual(self.client.get(route, headers={"Accept": "text/html"}).status_code, 404)
        self.assertEqual(self.client.get("/unknown", headers={"Accept": "application/json"}).status_code, 404)
        self.assertEqual(self.client.get("/getVoiceConfig", headers={"Accept": "text/html"}).status_code, 405)
        self.assertEqual(self.client.post("/unknown").status_code, 405)

    def test_private_and_parent_paths_are_not_served(self):
        self.compile_fixture()
        (self.build / ".env").write_text("dummy-private", encoding="utf-8")
        (self.build.parent / "outside.txt").write_text("dummy-outside", encoding="utf-8")
        for route in ["/.env", "/.local/voice-config.json", "/%2e%2e/outside.txt", "/server_python/main.py", "/C:/Windows/win.ini", "/index.html:stream", "/%2e%2e%5coutside.txt"]:
            response = self.client.get(route, headers={"Accept": "text/html"})
            self.assertEqual(response.status_code, 404)
            self.assertNotIn("dummy-", response.text)


if __name__ == "__main__":
    unittest.main()
