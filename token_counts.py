"""Short-lived local worker. Only calendar dates and token totals leave this process."""
import hashlib
import json
import os
import re
import sqlite3
import sys
import tempfile
from contextlib import closing
from pathlib import Path

import requests
import tiktoken

from translate import FA, _write_atomic

VOCAB_URL = "https://openaipublic.blob.core.windows.net/encodings/o200k_base.tiktoken"
VOCAB_SHA256 = "446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d"


def valid_vocab(path):
    return path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == VOCAB_SHA256


def prepare_vocab(dest, cached):
    if valid_vocab(dest):
        return
    if valid_vocab(cached):
        data = cached.read_bytes()
    else:
        response = requests.get(VOCAB_URL, timeout=(5, 15))
        response.raise_for_status()
        data = response.content
    if hashlib.sha256(data).hexdigest() != VOCAB_SHA256:
        raise ValueError("Invalid o200k_base vocabulary")
    dest.parent.mkdir(exist_ok=True)
    _write_atomic(dest, data)


def paired_counts(path, today):
    encoding = tiktoken.get_encoding("o200k_base")
    marks = re.compile(r"⟦[PSEB]⟧")
    days = {}
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        rows = db.execute("""
            SELECT date(updated,'unixepoch','localtime') AS day, direction, source, result
            FROM translations WHERE direction IN ('fa','en')
            AND day BETWEEN date(?,'-89 days') AND ?""", (today, today))
        for day, direction, source, result in rows:
            fa, en = (source, result) if direction == 'en' else (result, source)
            fa, en = marks.sub('', fa).strip(), marks.sub('', en).strip()
            if fa == en or not FA.search(fa) or not re.search('[a-zA-Z]', en):
                continue
            counts = days.setdefault(day, dict(day=day, fa=0, en=0))
            counts['fa'] += len(encoding.encode_ordinary(fa))
            counts['en'] += len(encoding.encode_ordinary(en))
    return list(days.values())


if __name__ == "__main__":
    prepare = sys.argv[1:] == ["--prepare"]
    # Keep the verified vocabulary in the app venv. Only setup may fetch it.
    cache = Path(tempfile.gettempdir()) / "data-gym-cache"
    key = hashlib.sha1(VOCAB_URL.encode()).hexdigest()
    vocab = (Path(sys.prefix) / "tokenizer" if sys.prefix != sys.base_prefix else cache) / key
    os.environ["TIKTOKEN_CACHE_DIR"] = str(vocab.parent)
    if prepare:
        prepare_vocab(vocab, cache / key)
        tiktoken.get_encoding("o200k_base")
    else:
        if not valid_vocab(vocab):
            raise ValueError("Missing or damaged o200k_base vocabulary")
        print(json.dumps(paired_counts(Path(sys.argv[1]), sys.argv[2])))
