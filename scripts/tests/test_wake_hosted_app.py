"""Run the wake and smoke scripts against a local server that mimics Render."""
import os
import subprocess
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]


def run(script, replies):
    """Serve each (status, routing header, body) in turn, repeating the last."""
    queue = list(replies)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            status, routing, body = queue.pop(0) if len(queue) > 1 else queue[0]
            self.send_response(status)
            if routing:
                self.send_header("x-render-routing", routing)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        return subprocess.run(
            ["bash", str(SCRIPTS / script)], capture_output=True, text=True, timeout=30,
            env={**os.environ, "APIVAULT_BASE_URL": f"http://127.0.0.1:{server.server_port}",
                 "WAKE_DEADLINE_SECONDS": "2", "WAKE_INTERVAL_SECONDS": "1"})
    finally:
        server.shutdown()
        server.server_close()


ASLEEP = (429, "hibernate-rate-limited", b"")
READY = (200, "", b'{"status":"ready"}')


class WakeTests(unittest.TestCase):
    def test_always_asleep_is_a_warning_not_an_outage(self):
        self.assertEqual(run("wake-hosted-app.sh", [ASLEEP]).returncode, 75)
        smoke = run("smoke-check.sh", [ASLEEP])
        self.assertEqual(smoke.returncode, 0)
        self.assertIn("::warning::Not checked", smoke.stdout)
        self.assertNotIn("smoke checks passed", smoke.stdout)

    def test_real_faults_still_fail(self):
        for replies in ([(503, "", b"")], [(429, "", b"")], [ASLEEP, (503, "", b"")], [(404, "", b"")]):
            with self.subTest(replies=replies):
                self.assertEqual(run("smoke-check.sh", replies).returncode, 1)

    def test_waking_app_is_checked(self):
        smoke = run("smoke-check.sh", [ASLEEP, READY])
        self.assertEqual(smoke.returncode, 0, smoke.stderr)
        self.assertIn("smoke checks passed", smoke.stdout)


if __name__ == "__main__":
    unittest.main()
