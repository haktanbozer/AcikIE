#!/usr/bin/env python3
"""Testler için sahte yardımcı program: gelen mesajları günlüğe yazar, gerçeği gibi yanıt verir."""
import json, os, struct, sys

LOG = os.environ.get("ACIKIE_TEST_LOG") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "messages.log")

def send(message):
    body = json.dumps(message).encode()
    sys.stdout.buffer.write(struct.pack("<I", len(body)) + body)
    sys.stdout.buffer.flush()

def log(message):
    with open(LOG, "a") as f:
        f.write(json.dumps({"pid": os.getpid(), **message}) + "\n")

def state(url):
    send({"type": "state", "url": url, "canGoBack": "sayfa2" in url, "canGoForward": False, "busy": False})

while True:
    header = sys.stdin.buffer.read(4)
    if len(header) < 4:
        log({"type": "eof"})
        break
    message = json.loads(sys.stdin.buffer.read(struct.unpack("<I", header)[0]))
    log(message)
    if message["type"] == "open":
        send({"type": "ready", "version": "test", "engine": "11"})
    if message["type"] in ("open", "navigate"):
        url = message["url"]
        if "mesgul" in url and message["type"] == "navigate":
            send({"type": "busy", "url": url})
            continue
        if "cokme" in url:
            sys.exit(1)
        if "dis-link" in url:
            send({"type": "blocked", "url": "http://baska.test/x", "content": False})
        elif "dis-betik" in url:
            state(url)
            send({"type": "blocked", "url": "http://cdn.test/a.js", "content": True})
        else:
            state(url)
            health = {"type": "health", "url": url, "errors": 0, "blank": False, "missing": False, "otherBits": 0, "asks": False, "file": "", "link": ""}
            if "eklenti-yok" in url: send({**health, "missing": True, "file": "IE_Plugins.exe"})
            elif "diger-bit" in url: send({**health, "otherBits": 64})
            elif "hatali" in url: send({**health, "errors": 3})
            elif "kisayol-" in url: send({"type": "shortcut", "name": url.split("kisayol-")[1]})
            send({"type": "title", "text": "Başlık " + url})
