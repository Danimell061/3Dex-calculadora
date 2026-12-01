import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import servidor

class Persistencia(unittest.TestCase):
    def test_gravacao_e_conflito(self):
        with tempfile.TemporaryDirectory() as temp:
            servidor.DATA = Path(temp)
            with servidor.connect() as db:
                db.execute("create table central(rev integer, content text)")
                dados = {k: [] for k in servidor.KEYS}
                db.execute("insert into central values(0, ?)", (json.dumps(dados),))
            with servidor.ThreadingHTTPServer(("127.0.0.1", 0), servidor.Central) as server:
                servidor.PORT = server.server_port
                origem = f"http://127.0.0.1:{servidor.PORT}"
                threading.Thread(target=server.serve_forever, daemon=True).start()
                try:
                    for asset in servidor.PUBLIC:
                        with urlopen(origem + "/" + asset) as resposta:
                            self.assertEqual(resposta.status, 200)
                    dados["orcamentos"].append({"nome": "Teste"})
                    req = Request(origem + "/dados", json.dumps({"rev": 0, "data": dados}).encode(), {"Origin": origem})
                    with urlopen(req) as resposta:
                        self.assertEqual(resposta.status, 200)
                    with self.assertRaises(HTTPError) as erro:
                        urlopen(req)
                    self.assertEqual(erro.exception.code, 409)
                    erro.exception.close()
                    with urlopen(origem + "/dados") as resposta:
                        self.assertEqual(json.load(resposta), {"rev": 1, "data": dados})
                finally:
                    server.shutdown()

