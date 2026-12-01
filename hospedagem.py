"""Entrada da central hospedada atrás de HTTPS."""
import json
import os
from hmac import compare_digest

from flask import Flask, abort, jsonify, request, send_from_directory
from servidor import KEYS, PUBLIC, ROOT, connect, inicializar

app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 32_000_000
senha = os.environ["CENTRAL_SENHA"].encode()
if len(senha) < 16:
    raise ValueError("Configure CENTRAL_SENHA com pelo menos 16 caracteres.")
inicializar()


@app.before_request
def autenticar():
    if request.endpoint == "saude":
        return
    cred = request.authorization
    if not (cred and cred.type == "basic" and cred.username == "admin"
            and compare_digest((cred.password or "").encode(), senha)):
        return "", 401, {"WWW-Authenticate": 'Basic realm="3Dex Lab", charset="UTF-8"'}


@app.after_request
def proteger_resposta(resposta):
    resposta.headers["Cache-Control"] = "no-store"
    resposta.headers["X-Frame-Options"] = "DENY"
    return resposta


@app.get("/saude")
def saude():
    with connect() as db:
        db.execute("select rev from central").fetchone()
    return "", 200


@app.get("/")
@app.get("/<arquivo>")
def pagina(arquivo=""):
    if arquivo not in PUBLIC:
        abort(404)
    nome, tipo = PUBLIC[arquivo]
    return send_from_directory(ROOT, nome, mimetype=tipo)


@app.route("/dados", methods=["GET", "POST"])
def dados():
    if request.method == "GET":
        with connect() as db:
            rev, content = db.execute("select rev,content from central").fetchone()
        return jsonify(rev=rev, data=json.loads(content))
    if request.headers.get("Origin") != "https://" + request.host:
        abort(403)
    req = request.get_json()
    if not isinstance(req, dict) or type(req.get("rev")) is not int:
        abort(400)
    data = req.get("data")
    if not isinstance(data, dict) or set(data) != KEYS or not all(isinstance(v, list) for v in data.values()):
        abort(400)
    try:
        content = json.dumps(data, allow_nan=False)
    except ValueError:
        abort(400)
    with connect() as db:
        if db.execute("update central set rev=rev+1, content=? where rev=?", (content, req["rev"])).rowcount == 0:
            abort(409)
    return jsonify({})
