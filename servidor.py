"""Central interna da 3Dex Lab. Execute com Python 3."""
import json
import os
import sqlite3
from contextlib import closing, contextmanager
import webbrowser
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("CENTRAL_DATA_DIR", str(ROOT / "dados")))
PORT = 8765
PUBLIC = {"": ("index.html", "text/html"), "app.js": ("app.js", "text/javascript"),
          "calculos.js": ("calculos.js", "text/javascript"), "estilo.css": ("estilo.css", "text/css")}
KEYS = {"materiais", "maquinas", "regras", "pecas", "orcamentos", "vendas", "despesas"}

@contextmanager
def connect():
    with closing(sqlite3.connect(DATA / "central.sqlite3")) as db, db:
        yield db

class Central(BaseHTTPRequestHandler):
    def reply(self, code, body, mime="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{PORT}":
            return self.send_error(403)
        if self.path == "/dados":
            with connect() as db:
                rev, content = db.execute("select rev, content from central").fetchone()
            return self.reply(200, json.dumps({"rev": rev, "data": json.loads(content)}).encode())
        asset = PUBLIC.get(self.path.removeprefix("/"))
        if not asset:
            return self.send_error(404)
        self.reply(200, (ROOT / asset[0]).read_bytes(), asset[1])

    def do_POST(self):
        if self.path != "/dados" or self.headers.get("Origin") != f"http://127.0.0.1:{PORT}" or self.headers.get("Host") != f"127.0.0.1:{PORT}":
            return self.send_error(403)
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= 32_000_000:
                return self.send_error(413)
            req = json.loads(self.rfile.read(size))
            data = req["data"]
            if set(data) != KEYS or not all(isinstance(v, list) for v in data.values()):
                raise ValueError()
            with connect() as db:
                updated = db.execute("update central set rev=rev+1, content=? where rev=?",
                                     (json.dumps(data, allow_nan=False), req["rev"]))
                if updated.rowcount == 0:
                    return self.send_error(409)
            self.reply(200, b'{}')
        except (ValueError, KeyError, TypeError):
            self.send_error(400)

def inicializar():
    DATA.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.execute("create table if not exists central(id integer primary key, rev integer, content text)")
        db.execute("insert or ignore into central values(1,0,?)", (json.dumps({k: [] for k in KEYS}),))

if __name__ == "__main__":
    inicializar()
    with ThreadingHTTPServer(("127.0.0.1", PORT), Central) as server:
        url = f"http://127.0.0.1:{PORT}/"
        print(f"3Dex Lab em {url} — mantenha esta janela aberta.", flush=True)
        webbrowser.open(url)
        server.serve_forever()
