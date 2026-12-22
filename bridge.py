"""Windows desktop companion with persistent SQLite translation cache, DPAPI provider config, and usage tracking."""
import asyncio
import ctypes
import json
import os
import re
import sqlite3
import sys
import threading
import time
from contextlib import nullcontext
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

import psutil
import requests
from websockets.asyncio.client import connect

try:
    from markdown_it import MarkdownIt
    _MD = MarkdownIt("gfm-like", {"linkify": False})
    _MD.validateLink = lambda url: not url.strip().lower().startswith(("javascript:", "vbscript:", "data:"))
except ImportError:
    _MD = None

from translate import (
    FA,
    MODELS,
    PRIVATE,
    ZH,
    is_already_target,
    prewarm_provider,
    public_provider_info,
    reap_idle_workers,
    sanitize_lang,
    save_provider_config,
    test_provider,
    translate_meta,
)

HOME = Path(__file__).resolve().parent
SCRIPT = (HOME / "chat.js").read_text(encoding="utf-8")
APPS = {"Antigravity": ("Antigravity", "Antigravity.exe"),
        "t3code-v2": ("t3code", "T3 Code (Beta).exe")}
active = {}
limits = asyncio.Semaphore(2)
background = asyncio.Semaphore(1)
MAX_CACHE_ROWS = 20000
PRELOAD_ROWS = 4000
LOG_FILE = PRIVATE / "bridge.log"
ERROR_CODES = {"tokens", "language", "sensitive", "size", "CLI", "incomplete", "auth", "timeout", "url", "model"}


def log_err(label: str, exc: BaseException):
    """Write lightweight error telemetry (no chat text or secrets) for debugging."""
    try:
        PRIVATE.mkdir(parents=True, exist_ok=True)
        if LOG_FILE.exists() and LOG_FILE.stat().st_size > 200_000:
            LOG_FILE.write_text("", encoding="utf-8")
        stamp = time.strftime("%Y-%m-%d %H:%M:%S")
        # Exception messages can contain request headers, provider responses or chat text.
        detail = str(exc) if isinstance(exc, ValueError) and str(exc) in ERROR_CODES else ""
        if isinstance(exc, requests.HTTPError) and exc.response is not None:
            detail = str(exc.response.status_code)
        with LOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(f"[{stamp}] {label}: {type(exc).__name__} {detail}\n")
    except OSError:
        pass


class Store:
    """Crash-safe SQLite store for translations, UI state, per-thread views, and token usage."""

    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._db = sqlite3.connect(str(path), check_same_thread=False)
        self._db.execute("PRAGMA journal_mode=WAL")
        self._db.execute("PRAGMA synchronous=NORMAL")
        self._db.executescript("""
            CREATE TABLE IF NOT EXISTS translations (
                direction TEXT NOT NULL,
                source TEXT NOT NULL,
                result TEXT NOT NULL,
                provider TEXT NOT NULL DEFAULT '',
                updated INTEGER NOT NULL,
                PRIMARY KEY (direction, source)
            );
            CREATE INDEX IF NOT EXISTS idx_tr_updated ON translations(updated DESC);
            CREATE TABLE IF NOT EXISTS state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS usage (
                provider TEXT PRIMARY KEY,
                calls INTEGER NOT NULL DEFAULT 0,
                cache_hits INTEGER NOT NULL DEFAULT 0,
                input_tokens INTEGER NOT NULL DEFAULT 0,
                cached_tokens INTEGER NOT NULL DEFAULT 0,
                output_tokens INTEGER NOT NULL DEFAULT 0,
                chars_in INTEGER NOT NULL DEFAULT 0,
                chars_out INTEGER NOT NULL DEFAULT 0,
                updated INTEGER NOT NULL
            );
        """)
        self._db.commit()

    def get(self, direction: str, source: str):
        with self._lock:
            row = self._db.execute(
                "SELECT result FROM translations WHERE direction=? AND source=?",
                (direction, source),
            ).fetchone()
            return row[0] if row else None

    def lookup(self, direction: str, sources: list[str]) -> dict[str, str]:
        if not sources:
            return {}
        out = {}
        with self._lock:
            for i in range(0, len(sources), 200):
                chunk = sources[i:i + 200]
                placeholders = ",".join("?" * len(chunk))
                rows = self._db.execute(
                    f"SELECT source, result FROM translations WHERE direction=? AND source IN ({placeholders})",
                    [direction, *chunk],
                ).fetchall()
                for src, res in rows:
                    out[src] = res
        return out

    def put_pairs(self, direction: str, pairs: list[tuple[str, str]], provider: str, ignore_existing: bool = False):
        if not pairs:
            return
        now = int(time.time())
        verb = "INSERT OR IGNORE" if ignore_existing else "INSERT OR REPLACE"
        with self._lock:
            self._db.executemany(
                f"{verb} INTO translations(direction, source, result, provider, updated) VALUES(?,?,?,?,?)",
                [(direction, src, res, provider, now) for src, res in pairs if src and res],
            )
            count = self._db.execute("SELECT COUNT(*) FROM translations").fetchone()[0]
            if count > MAX_CACHE_ROWS:
                self._db.execute(
                    "DELETE FROM translations WHERE rowid IN ("
                    "SELECT rowid FROM translations ORDER BY updated ASC LIMIT ?)",
                    (count - MAX_CACHE_ROWS,),
                )
            self._db.commit()

    def record_usage(self, provider: str, usage: dict, chars_in: int, chars_out: int, cache_hits: int = 0):
        now = int(time.time())
        calls = 0 if cache_hits and not usage else 1
        with self._lock:
            self._db.execute("""
                INSERT INTO usage(provider, calls, cache_hits, input_tokens, cached_tokens, output_tokens, chars_in, chars_out, updated)
                VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(provider) DO UPDATE SET
                    calls = calls + excluded.calls,
                    cache_hits = cache_hits + excluded.cache_hits,
                    input_tokens = input_tokens + excluded.input_tokens,
                    cached_tokens = cached_tokens + excluded.cached_tokens,
                    output_tokens = output_tokens + excluded.output_tokens,
                    chars_in = chars_in + excluded.chars_in,
                    chars_out = chars_out + excluded.chars_out,
                    updated = excluded.updated
            """, (
                provider, calls, cache_hits,
                int(usage.get("input_tokens") or 0),
                int(usage.get("cached_tokens") or 0),
                int(usage.get("output_tokens") or 0),
                chars_in, chars_out, now,
            ))
            self._db.commit()

    def save_state(self, app: str, payload: dict):
        now = int(time.time())
        with self._lock:
            if "appState" in payload and isinstance(payload["appState"], dict):
                self._db.execute(
                    "INSERT OR REPLACE INTO state(key, value, updated) VALUES(?,?,?)",
                    (f"app:{app}", json.dumps(payload["appState"], ensure_ascii=False), now),
                )
            if "thread" in payload and "view" in payload and isinstance(payload["thread"], str):
                self._db.execute(
                    "INSERT OR REPLACE INTO state(key, value, updated) VALUES(?,?,?)",
                    (f"view:{app}:{payload['thread']}", json.dumps(payload["view"], ensure_ascii=False), now),
                )
                self._db.execute(
                    "DELETE FROM state WHERE key LIKE ? AND key NOT IN ("
                    "SELECT key FROM state WHERE key LIKE ? ORDER BY updated DESC LIMIT 200)",
                    (f"view:{app}:%", f"view:{app}:%"),
                )
            self._db.commit()
        if "seed" in payload and isinstance(payload["seed"], list):
            by_dir = {}
            for item in payload["seed"]:
                if isinstance(item, list) and len(item) == 3:
                    try:
                        d = sanitize_lang(item[0])
                    except ValueError:
                        continue
                    if d == "en" or _valid_pair(item[1], item[2], d):
                        by_dir.setdefault(d, []).append((item[1], item[2]))
            for d, pairs in by_dir.items():
                if pairs:
                    self.put_pairs(d, pairs, "migrated", ignore_existing=True)

    def snapshot(self, app: str, limit: int = PRELOAD_ROWS) -> dict:
        with self._lock:
            row = self._db.execute("SELECT value FROM state WHERE key=?", (f"app:{app}",)).fetchone()
            app_state = json.loads(row[0]) if row else None
            prefix = f"view:{app}:"
            view_rows = self._db.execute(
                "SELECT key, value FROM state WHERE key LIKE ? ORDER BY updated DESC, rowid DESC LIMIT 150",
                (prefix + "%",),
            ).fetchall()
            views = {k[len(prefix):]: json.loads(v) for k, v in reversed(view_rows)}
            raw_cache = list(reversed(self._db.execute(
                "SELECT direction, source, result FROM translations ORDER BY updated DESC, rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()))
            cache = [r for r in raw_cache if r[0] == "en" or _valid_pair(r[1], r[2], r[0])]
            total_cached = self._db.execute("SELECT COUNT(*) FROM translations").fetchone()[0]
            u_rows = self._db.execute(
                "SELECT provider, calls, cache_hits, input_tokens, cached_tokens, output_tokens FROM usage"
            ).fetchall()
        stats = {
            r[0]: {"calls": r[1], "cache_hits": r[2], "input_tokens": r[3], "cached_tokens": r[4], "output_tokens": r[5]}
            for r in u_rows
        }
        return {
            "appState": app_state,
            "views": views,
            "cache": cache,
            "cacheTotal": total_cached,
            "stats": stats,
            "providers": public_provider_info(),
        }

    def close(self):
        with self._lock:
            self._db.close()


_store = None
_store_lock = threading.Lock()
MARK_RE = re.compile(r"⟦[SEB]⟧")
ALL_MARK_RE = re.compile(r"⟦[PSEB]⟧")
EN_WORD_RE = re.compile(r"[a-z]{2,}", re.I)
SENTENCE_END_RE = re.compile(r"[.?!]\s+")
PROSE_TAGS = {"p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "th", "td", "caption", "figcaption", "dt", "dd", "blockquote"}
SPECIAL_TAGS = {"picture", "img", "video", "audio", "canvas", "svg", "iframe", "object", "embed", "math", "pre", "code", "kbd", "samp", "button", "input", "textarea", "select", "summary"}
INLINE_KEEP = {"a", "strong", "b", "em", "i", "s", "del", "mark", "ol", "ul", "li", "p", "blockquote", "span", "div", "u", "small", "sub", "sup"}
BLOCK_URL_PROTO = re.compile(r"^(?:command|file|vscode|t3code):", re.I)
BLOCK_URL_TEXT = re.compile(r"^(?:https?://|www\.|[/@])")
T3_STATE_DB = Path.home() / ".t3" / "userdata" / "statev2.sqlite"
AG_BRAIN_DIR = Path.home() / ".gemini" / "antigravity" / "brain"


class _HtmlNode:
    __slots__ = ("tag", "attrs", "children", "text")

    def __init__(self, tag=None, attrs=None, text=None):
        self.tag = tag
        self.attrs = attrs or {}
        self.children = []
        self.text = text


class _HtmlTree(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = _HtmlNode("div")
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = _HtmlNode(tag.lower(), {k.lower(): (v or "") for k, v in attrs})
        self.stack[-1].children.append(node)
        if node.tag not in self.VOID:
            self.stack.append(node)

    def handle_endtag(self, tag):
        t = tag.lower()
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == t:
                del self.stack[i:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(_HtmlNode(text=data))


def _node_text(node: _HtmlNode) -> str:
    return node.text if node.text is not None else "".join(_node_text(c) for c in node.children)


def _has_tag(node: _HtmlNode, tags: set[str]) -> bool:
    return any(c.tag in tags or (c.tag is not None and _has_tag(c, tags)) for c in node.children)


def _has_literal_marker(node: _HtmlNode) -> bool:
    if node.text is not None:
        return bool(ALL_MARK_RE.search(node.text))
    if node.tag in SPECIAL_TAGS:
        return False
    return any(_has_literal_marker(c) for c in node.children)


def _encode_html_node(el: _HtmlNode) -> str:
    def walk(node: _HtmlNode) -> str:
        if node.text is not None:
            return node.text
        if node is not el:
            is_special = node.tag in SPECIAL_TAGS or node.tag not in INLINE_KEEP
            if not is_special and node.tag == "a":
                href = node.attrs.get("href", "").strip()
                txt = _node_text(node).strip()
                if BLOCK_URL_PROTO.match(href) or BLOCK_URL_TEXT.match(txt):
                    is_special = True
            if is_special:
                return "⟦B⟧"
            if node.tag not in ("span", "div"):
                return "⟦S⟧" + "".join(walk(c) for c in node.children) + "⟦E⟧"
        return "".join(walk(c) for c in node.children)
    return walk(el).strip()


def md_to_blocks(markdown_text: str) -> list[str]:
    """Convert raw Markdown to the exact encoded prose blocks chat.js produces on live DOM."""
    if not _MD or not markdown_text or not markdown_text.strip():
        return []
    tree = _HtmlTree()
    tree.feed(_MD.render(markdown_text))
    blocks = []

    def collect(node: _HtmlNode, in_prose: bool = False):
        for c in node.children:
            if c.tag is None or c.tag in SPECIAL_TAGS:
                continue
            is_prose = c.tag in PROSE_TAGS and not (c.tag == "blockquote" and _has_tag(c, {"p", "ul", "ol", "li"}))
            if is_prose and not in_prose:
                if _node_text(c).strip() and not _has_literal_marker(c):
                    enc = _encode_html_node(c)
                    if enc:
                        blocks.append(enc)
                continue
            collect(c, in_prose or is_prose)

    collect(tree.root)
    return blocks


def _split_long_block(text: str) -> list[str]:
    pieces = []
    while len(text) > 5500:
        sample = text[:5500]
        ends = list(SENTENCE_END_RE.finditer(sample))
        end = ends[-1].start() + 1 if ends and ends[-1].start() > 1800 else sample.rfind(" ")
        if end < 1:
            return []
        pieces.append(text[:end])
        text = text[end:].lstrip()
    pieces.append(text)
    return pieces


def _thread_uuid(app: str, thread_key: str) -> str:
    if not isinstance(thread_key, str):
        return ""
    if app == "t3code":
        m = re.match(r"^t3:#?/[^/?#]+/([A-Za-z0-9_-]{8,80})$", thread_key)
        return m.group(1) if m else ""
    m = re.match(r"^ag:/c/([a-fA-F0-9-]{8,64})$", thread_key)
    return m.group(1) if m else ""


def _ag_transcript_path(conv_id: str) -> Path | None:
    logs = AG_BRAIN_DIR / conv_id / ".system_generated" / "logs"
    for name in ("transcript_full.jsonl", "transcript.jsonl"):
        p = logs / name
        if p.is_file():
            return p
    return None


def _bg_watermark(app: str, thread_id: str) -> tuple[str | int, set[str]]:
    if app == "t3code":
        if not T3_STATE_DB.is_file():
            return ("", set())
        try:
            con = sqlite3.connect(f"file:{T3_STATE_DB}?mode=ro", uri=True, timeout=0.5)
            try:
                rows = con.execute(
                    "SELECT message_id, updated_at FROM orchestration_v2_projection_messages "
                    "WHERE thread_id=? AND role='assistant' AND streaming=0 ORDER BY updated_at DESC LIMIT 20",
                    (thread_id,),
                ).fetchall()
            finally:
                con.close()
            if not rows:
                return ("", set())
            return (rows[0][1] or "", {r[0] for r in rows})
        except sqlite3.Error:
            return ("", set())
    path = _ag_transcript_path(thread_id)
    if not path:
        return (0, set())
    try:
        max_idx = 0
        seen = set()
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if '"PLANNER_RESPONSE"' not in line:
                    continue
                obj = json.loads(line)
                if obj.get("type") == "PLANNER_RESPONSE" and obj.get("status") == "DONE":
                    idx = int(obj.get("step_index") or 0)
                    if idx > max_idx:
                        max_idx = idx
                    seen.add(str(idx))
        return (max_idx, seen)
    except (OSError, ValueError):
        return (0, set())


def _bg_new_messages(app: str, thread_id: str, watermark: str | int, seen: set[str]) -> list[tuple[str, str]]:
    if app == "t3code":
        if not T3_STATE_DB.is_file():
            return []
        try:
            con = sqlite3.connect(f"file:{T3_STATE_DB}?mode=ro", uri=True, timeout=0.5)
            try:
                rows = con.execute(
                    "SELECT message_id, payload_json FROM orchestration_v2_projection_messages "
                    "WHERE thread_id=? AND role='assistant' AND streaming=0 AND updated_at>=? "
                    "ORDER BY updated_at ASC, message_id",
                    (thread_id, str(watermark or "")),
                )
                out = []
                for mid, pjson in rows:
                    if mid in seen:
                        continue
                    text = (json.loads(pjson).get("text") or "").strip()
                    if text:
                        out.append((mid, text))
                        if len(out) == 8:
                            break
                return out
            finally:
                con.close()
        except (sqlite3.Error, ValueError, KeyError):
            return []
    path = _ag_transcript_path(thread_id)
    if not path:
        return []
    try:
        wm_idx = int(watermark or 0)
        out = []
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                if '"PLANNER_RESPONSE"' not in line:
                    continue
                obj = json.loads(line)
                if obj.get("type") == "PLANNER_RESPONSE" and obj.get("status") == "DONE":
                    idx = int(obj.get("step_index") or 0)
                    key = str(idx)
                    content = (obj.get("content") or "").strip()
                    if content and idx > wm_idx and key not in seen:
                        out.append((key, content))
        return out[-6:]
    except (OSError, ValueError):
        return []


def get_store() -> Store:
    global _store
    if _store is None:
        with _store_lock:
            if _store is None:
                _store = Store(PRIVATE / "cache.db")
    return _store


def _valid_pair(src: str, dst: str, lang: str = "fa") -> bool:
    """Validate an individual target cache pair while allowing natural word-order shifts around inline tags."""
    if not dst or not dst.strip():
        return False
    if MARK_RE.findall(src) != MARK_RE.findall(dst):
        return False
    src_parts = MARK_RE.split(src)
    dst_parts = MARK_RE.split(dst)
    marks = MARK_RE.findall(src)
    for idx, m in enumerate(marks):
        if m == "⟦S⟧" and idx + 1 < len(marks) and marks[idx + 1] == "⟦E⟧":
            if src_parts[idx + 1].strip() and not dst_parts[idx + 1].strip():
                return False
    plain = MARK_RE.sub("", dst).strip()
    if not plain:
        return False
    if lang == "fa" and dst != src and not FA.search(plain) and len(EN_WORD_RE.findall(MARK_RE.sub("", src))) >= 3:
        return False
    if lang == "zh" and dst != src and not ZH.search(plain) and len(EN_WORD_RE.findall(MARK_RE.sub("", src))) >= 3:
        return False
    return True


def _valid_fa_pair(src: str, dst: str) -> bool:
    return _valid_pair(src, dst, "fa")


def _translate_reply_batch(provider: str, lang: str, missing: list[str], cancel: threading.Event | None = None) -> list[str]:
    """Translate reply blocks; keep valid entries and recurse only on failing blocks without multiplying retries."""
    if cancel is not None and cancel.is_set():
        raise ValueError("timeout")
    st = get_store()
    req_text = "\n⟦P⟧\n".join(missing)
    try:
        # Use single attempt on multi-block batches so bisection handles errors without 2x retries per split level.
        translated, usage = translate_meta(provider, lang, req_text, retries=1) if len(missing) > 1 else translate_meta(provider, lang, req_text)
        values = [v.strip() for v in translated.split("⟦P⟧")]
        if len(values) != len(missing):
            if not usage.get("skipped"):
                st.record_usage(provider, usage, len(req_text), len(translated))
            raise ValueError("incomplete")
        valid_pairs = []
        out = [None] * len(missing)
        bad_idx = []
        for idx, (src, val) in enumerate(zip(missing, values)):
            if _valid_pair(src, val, lang):
                valid_pairs.append((src, val))
                out[idx] = val
            else:
                bad_idx.append(idx)
        if valid_pairs:
            st.put_pairs(lang, valid_pairs, provider)
        if not usage.get("skipped"):
            st.record_usage(provider, usage, len(req_text), len(translated))
        if not bad_idx:
            return out
        if len(missing) == 1:
            raise ValueError("incomplete")
        # Reuse already-validated blocks and only retry the failing subset (no wasted re-translation of good blocks).
        retry_items = [missing[i] for i in bad_idx]
        if len(retry_items) == len(missing):
            mid = len(missing) // 2
            return _translate_reply_batch(provider, lang, missing[:mid], cancel) + _translate_reply_batch(provider, lang, missing[mid:], cancel)
        retried = _translate_reply_batch(provider, lang, retry_items, cancel)
        for i, val in zip(bad_idx, retried):
            out[i] = val
        return out
    except ValueError as err:
        if len(missing) > 1 and str(err) in ("incomplete", "tokens", "language", "sensitive"):
            mid = len(missing) // 2
            return _translate_reply_batch(provider, lang, missing[:mid], cancel) + _translate_reply_batch(provider, lang, missing[mid:], cancel)
        raise


def translate_cached(provider: str, lang: str, body: str, cancel: threading.Event | None = None) -> str:
    lang = sanitize_lang(lang)
    st = get_store()
    if lang != "en":
        parts = body.split("\n⟦P⟧\n")
        raw_cached = st.lookup(lang, parts)
        cached = {src: dst for src, dst in raw_cached.items() if _valid_pair(src, dst, lang)}
        passthrough = {p: p for p in parts if p not in cached and is_already_target(p, lang)}
        missing_idx = [i for i, p in enumerate(parts) if p not in cached and p not in passthrough]
        if not missing_idx:
            if cached:
                st.record_usage(provider, {}, 0, 0, cache_hits=sum(1 for p in parts if p in cached))
            return "\n⟦P⟧\n".join(cached.get(p, passthrough.get(p, p)) for p in parts)
        if cached:
            st.record_usage(provider, {}, 0, 0, cache_hits=sum(1 for p in parts if p in cached))
        missing = [parts[i] for i in missing_idx]
        values = _translate_reply_batch(provider, lang, missing, cancel)
        out = [cached.get(p, passthrough.get(p, "")) for p in parts]
        for idx, val in zip(missing_idx, values):
            out[idx] = val
        return "\n⟦P⟧\n".join(out)

    hit = st.get(lang, body)
    if hit is not None:
        st.record_usage(provider, {}, 0, 0, cache_hits=1)
        return hit
    translated, usage = translate_meta(provider, lang, body)
    st.put_pairs(lang, [(body, translated)], provider)
    if not usage.get("skipped"):
        st.record_usage(provider, usage, len(body), len(translated))
    return translated


def targets():
    results = {}
    ports = {c.laddr.port: c.pid for c in psutil.net_connections("tcp")
             if c.status == "LISTEN" and c.laddr.ip == "127.0.0.1"}
    for profile, (folder, exe) in APPS.items():
        try:
            file = Path(os.environ["APPDATA"]) / profile / "DevToolsActivePort"
            port = int(file.read_text().splitlines()[0])
            binary = Path(os.environ["LOCALAPPDATA"]) / "Programs" / folder / exe
            if not binary.samefile(psutil.Process(ports[port]).exe()):
                continue
            with requests.Session() as session:
                session.trust_env = False
                pages = session.get(f"http://127.0.0.1:{port}/json/list", timeout=2, allow_redirects=False).json()
            for page in pages:
                try:
                    url = urlsplit(page["url"])
                    if page["type"] != "page" or not re.fullmatch("[a-fA-F0-9]+", page["id"]):
                        continue
                    if folder == "t3code":
                        if (url.scheme, url.netloc) != ("t3code", "app"):
                            continue
                    elif (url.scheme != "http" or url.hostname != "127.0.0.1" or
                          url.port not in ports or
                          not (binary.parent / "resources/bin/language_server.exe").samefile(psutil.Process(ports[url.port]).exe())):
                        continue
                    results[f"ws://127.0.0.1:{port}/devtools/page/{page['id']}"] = folder
                except (OSError, ValueError, KeyError, psutil.Error):
                    continue
        except (OSError, ValueError, IndexError, KeyError, psutil.Error):
            continue
    return results


async def serve(url, app):
    tx_workers = set()
    store_workers = set()
    cancel_ev = threading.Event()
    st = get_store()
    async with connect(url, proxy=None, open_timeout=4, close_timeout=1, max_size=2**24) as ws:
        seq = 0
        queued = []

        async def send(method, **params):
            nonlocal seq
            seq += 1
            await ws.send(json.dumps(dict(id=seq, method=method, params=params)))
            return seq

        async def call(method, **params):
            i = await send(method, **params)
            while True:
                data = json.loads(await asyncio.wait_for(ws.recv(), 6))
                if data.get("id") == i:
                    if "result" not in data:
                        raise RuntimeError("CDP")
                    return data["result"]
                if data.get("method") == "Runtime.bindingCalled":
                    queued.append(data)

        frame = (await call("Page.getFrameTree"))["frameTree"]["frame"]
        guard = ("location.protocol==='t3code:' && location.host==='app' && !!window.desktopBridge"
                 if app == "t3code" else "location.hostname==='127.0.0.1' && !!window.electronNative && !!window.electronUpdater")
        if not (await call("Runtime.evaluate", expression=guard))["result"].get("value"):
            return
        ctx = (await call("Page.createIsolatedWorld", frameId=frame["id"], worldName="ChatTranslate"))["executionContextId"]
        await call("Runtime.addBinding", name="translateText", executionContextId=ctx)
        await call("Runtime.addBinding", name="chatStore", executionContextId=ctx)
        await call("Runtime.enable")
        await call("Page.enable")
        initial = await asyncio.to_thread(st.snapshot, app)
        app_st = dict(initial.get("appState") or {})
        active_thread = ""
        watched = {}
        bg_busy = False
        if app_st.get("on"):
            prewarm_provider(app_st.get("provider") or ("Codex" if app == "t3code" else "Antigravity"))
        models_map = (initial.get("providers") or {}).get("models") or MODELS
        code = f"({SCRIPT})({json.dumps(app)}, {json.dumps(models_map, ensure_ascii=False)}, {json.dumps(initial, ensure_ascii=False)})"
        result = await call("Runtime.evaluate", expression=code, contextId=ctx)
        if "exceptionDetails" in result:
            raise RuntimeError("UI")
        active[url] = app

        async def respond(data):
            task_id = None
            provider = ""
            try:
                task_id, provider, lang, body = json.loads(data)
                if type(task_id) is not int:
                    return
                clean_lang = sanitize_lang(lang)
                # Fast path: return 100% SQLite cache hits immediately without waiting behind background pre-translation.
                cached_hit = None
                if clean_lang != "en":
                    parts = body.split("\n⟦P⟧\n")
                    raw = await asyncio.to_thread(st.lookup, clean_lang, parts)
                    ok_map = {s: d for s, d in raw.items() if _valid_pair(s, d, clean_lang)}
                    if all(p in ok_map or is_already_target(p, clean_lang) for p in parts):
                        cached_hit = "\n⟦P⟧\n".join(ok_map.get(p, p) for p in parts)
                        if ok_map:
                            await asyncio.to_thread(st.record_usage, provider, {}, 0, 0, sum(1 for p in parts if p in ok_map))
                if cached_hit is not None:
                    value = cached_hit
                else:
                    async with background if clean_lang != "en" else nullcontext():
                        async with limits:
                            value = await asyncio.to_thread(translate_cached, provider, clean_lang, body, cancel_ev)
                reply = [task_id, value, ""]
            except requests.HTTPError as error:
                log_err("http", error)
                reply = [task_id, "", "HTTP " + str(error.response.status_code)]
            except ValueError as error:
                reason = str(error)
                log_err("translate", error)
                reply = [task_id, "", reason if reason in ERROR_CODES else "error"]
            except Exception as error:
                log_err("respond", error)
                reply = [task_id, "", "error"]
            if task_id is not None:
                await send("Runtime.evaluate", expression="globalThis.chatResult?.(..." + json.dumps(reply) + ")", contextId=ctx)

        async def handle_store(data):
            req_id = None
            try:
                msg = json.loads(data)
                kind = msg.get("type")
                req_id = msg.get("id")
                if kind == "save":
                    await asyncio.to_thread(st.save_state, app, msg)
                    new_st = msg.get("appState")
                    if isinstance(new_st, dict):
                        app_st.update(new_st)
                        if app_st.get("on"):
                            prewarm_provider(app_st.get("provider", ""))
                elif kind == "activeThread":
                    nonlocal active_thread
                    active_thread = _thread_uuid(app, msg.get("thread") or "")
                elif kind == "watch":
                    tid = _thread_uuid(app, msg.get("thread") or "")
                    if tid:
                        now = time.time()
                        if tid in watched:
                            watched[tid]["expires"] = now + 900
                        else:
                            wm, seen = await asyncio.to_thread(_bg_watermark, app, tid)
                            if len(watched) >= 12:
                                oldest = min(watched, key=lambda k: watched[k]["expires"])
                                watched.pop(oldest, None)
                            watched[tid] = {"expires": now + 900, "wm": wm, "seen": seen}
                elif kind == "lookup":
                    direction = sanitize_lang(msg.get("dir", "fa"))
                    sources = msg.get("sources") or []
                    if type(req_id) is int and isinstance(sources, list):
                        raw_found = await asyncio.to_thread(st.lookup, direction, sources[:200])
                        found = raw_found if direction == "en" else {s: d for s, d in raw_found.items() if _valid_pair(s, d, direction)}
                        await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, found], ensure_ascii=False) + ")", contextId=ctx)
                elif kind == "saveConfig":
                    info = await asyncio.to_thread(
                        save_provider_config,
                        msg.get("builtinModels"),
                        msg.get("custom"),
                        msg.get("keys"),
                    )
                    if type(req_id) is int:
                        await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, {"ok": True, "providers": info}], ensure_ascii=False) + ")", contextId=ctx)
                elif kind == "testProvider":
                    prov = str(msg.get("provider") or "")
                    tlang = str(msg.get("targetLang") or "fa")
                    res = await asyncio.to_thread(test_provider, prov, tlang)
                    if type(req_id) is int:
                        await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, res], ensure_ascii=False) + ")", contextId=ctx)
            except requests.HTTPError as error:
                log_err("store_http", error)
                if type(req_id) is int:
                    err_body = {} if kind == "lookup" else {"ok": False, "error": f"HTTP {error.response.status_code}"}
                    await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, err_body], ensure_ascii=False) + ")", contextId=ctx)
            except ValueError as error:
                log_err("store_val", error)
                if type(req_id) is int:
                    err_body = {} if kind == "lookup" else {"ok": False, "error": str(error) if str(error) in ERROR_CODES else "error"}
                    await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, err_body], ensure_ascii=False) + ")", contextId=ctx)
            except Exception as error:
                log_err("store", error)
                if type(req_id) is int:
                    err_body = {} if kind == "lookup" else {"ok": False, "error": "error"}
                    await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, err_body], ensure_ascii=False) + ")", contextId=ctx)

        def _t3_streaming_threads() -> list[str]:
            if app != "t3code" or not T3_STATE_DB.is_file():
                return []
            try:
                con = sqlite3.connect(f"file:{T3_STATE_DB}?mode=ro", uri=True, timeout=0.5)
                try:
                    rows = con.execute(
                        "SELECT DISTINCT thread_id FROM orchestration_v2_projection_messages "
                        "WHERE role='assistant' AND streaming=1 LIMIT 6"
                    ).fetchall()
                finally:
                    con.close()
                return [r[0] for r in rows if r[0]]
            except sqlite3.Error:
                return []

        if app == "t3code" and app_st.get("on") and app_st.get("mode", "smart") != "manual":
            now_init = time.time()
            for st_tid in await asyncio.to_thread(_t3_streaming_threads):
                wm, seen = await asyncio.to_thread(_bg_watermark, app, st_tid)
                watched[st_tid] = {"expires": now_init + 900, "wm": wm, "seen": seen}

        async def pretranslate_watched():
            nonlocal bg_busy
            # Never contend with an active-tab translation or manual click.
            if bg_busy or tx_workers or not _MD or not app_st.get("on") or app_st.get("mode", "smart") == "manual":
                return
            now = time.time()
            for tid in [k for k, v in watched.items() if now > v["expires"]]:
                watched.pop(tid, None)
            if not watched:
                return
            bg_busy = True
            try:
                provider = app_st.get("provider") or ("Codex" if app == "t3code" else "Antigravity")
                target_lang = sanitize_lang(app_st.get("targetLang") or "fa")
                if target_lang == "en":
                    return
                for tid, entry in list(watched.items()):
                    if cancel_ev.is_set() or tx_workers or tid == active_thread or not app_st.get("on") or app_st.get("mode", "smart") == "manual":
                        continue
                    msgs = await asyncio.to_thread(_bg_new_messages, app, tid, entry["wm"], entry["seen"])
                    for mid, text in msgs:
                        if cancel_ev.is_set() or tx_workers or tid == active_thread:
                            break
                        raw_blocks = md_to_blocks(text)
                        parts = []
                        seen_p = set()
                        for b in raw_blocks:
                            if is_already_target(b, target_lang):
                                continue
                            for piece in _split_long_block(b):
                                if piece and piece not in seen_p and not is_already_target(piece, target_lang):
                                    seen_p.add(piece)
                                    parts.append(piece)
                        if not parts:
                            entry["seen"].add(mid)
                            continue
                        existing = await asyncio.to_thread(st.lookup, target_lang, parts)
                        missing = [p for p in parts if not (p in existing and _valid_pair(p, existing[p], target_lang))]
                        seeded = []
                        ok_all = True
                        while missing and not cancel_ev.is_set():
                            batch = [missing.pop(0)]
                            blen = len(batch[0])
                            while missing and blen + len(missing[0]) + 5 <= 4500 and len(batch) < 16:
                                blen += len(missing[0]) + 5
                                batch.append(missing.pop(0))
                            try:
                                async with background:
                                    async with limits:
                                        val = await asyncio.to_thread(
                                            translate_cached, provider, target_lang, "\n⟦P⟧\n".join(batch), cancel_ev
                                        )
                                vals = [v.strip() for v in val.split("⟦P⟧")]
                                if len(vals) == len(batch):
                                    for src, dst in zip(batch, vals):
                                        if _valid_pair(src, dst, target_lang):
                                            seeded.append([src, dst])
                            except Exception as err:
                                log_err("bg_pretranslate", err)
                                ok_all = False
                                break
                        if seeded and not cancel_ev.is_set():
                            await send(
                                "Runtime.evaluate",
                                expression="globalThis.chatCacheSeed?.(" + json.dumps([target_lang, seeded], ensure_ascii=False) + ")",
                                contextId=ctx,
                            )
                        if ok_all:
                            entry["seen"].add(mid)
            finally:
                bg_busy = False

        async def pulse():
            while True:
                await asyncio.sleep(2)
                await send("Runtime.evaluate", expression="globalThis.chatTranslationTick?.()", contextId=ctx)
                if watched and not bg_busy:
                    worker = asyncio.create_task(pretranslate_watched())
                    store_workers.add(worker)
                    worker.add_done_callback(store_workers.discard)

        async def fail_fast(payload_str, err_code):
            try:
                task_id = json.loads(payload_str)[0]
                if type(task_id) is int:
                    await send("Runtime.evaluate", expression="globalThis.chatResult?.(" + json.dumps([task_id, "", err_code]) + ")", contextId=ctx)
            except Exception:
                pass

        def dispatch(data):
            p = data.get("params", {})
            if data.get("method") != "Runtime.bindingCalled" or p.get("executionContextId") != ctx:
                return
            name = p.get("name")
            payload_str = p.get("payload", "")
            if name == "chatStore" and len(payload_str) < 500000 and len(store_workers) < 16:
                worker = asyncio.create_task(handle_store(payload_str))
                store_workers.add(worker)
                worker.add_done_callback(store_workers.discard)
            elif name == "translateText":
                if len(payload_str) >= 70000:
                    worker = asyncio.create_task(fail_fast(payload_str, "size"))
                    store_workers.add(worker)
                    worker.add_done_callback(store_workers.discard)
                elif len(tx_workers) >= 8:
                    worker = asyncio.create_task(fail_fast(payload_str, "timeout"))
                    store_workers.add(worker)
                    worker.add_done_callback(store_workers.discard)
                else:
                    worker = asyncio.create_task(respond(payload_str))
                    tx_workers.add(worker)
                    worker.add_done_callback(tx_workers.discard)

        heartbeat = asyncio.create_task(pulse())
        try:
            for early in queued:
                dispatch(early)
            queued.clear()
            async for event in ws:
                data = json.loads(event)
                p = data.get("params", {})
                if data.get("method") == "Page.frameNavigated" and "parentId" not in p["frame"]:
                    break
                dispatch(data)
        finally:
            cancel_ev.set()
            heartbeat.cancel()
            await asyncio.gather(heartbeat, return_exceptions=True)
            active.pop(url, None)
            for task in (*tx_workers, *store_workers):
                task.cancel()


async def main():
    tasks = {}
    status = PRIVATE / "status.json"
    previous = None
    status.write_text(json.dumps({"pid": os.getpid(), "connected": []}))
    while True:
        endpoints = {}
        try:
            endpoints = await asyncio.to_thread(targets)
            for url, task in list(tasks.items()):
                if task.done():
                    if not task.cancelled():
                        exc = task.exception()
                        if exc:
                            log_err("serve", exc)
                    del tasks[url]
                elif url not in endpoints:
                    task.cancel()
                    del tasks[url]
            for url, app in endpoints.items():
                if url not in tasks:
                    tasks[url] = asyncio.create_task(serve(url, app))
            current = sorted(active.values())
            if current != previous:
                status.write_text(json.dumps({"pid": os.getpid(), "connected": current}))
                previous = current
            reap_idle_workers()
        except Exception as exc:
            log_err("main_loop", exc)
        await asyncio.sleep(3 if endpoints else 4)


if __name__ == "__main__":
    PRIVATE.mkdir(exist_ok=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.restype = ctypes.c_void_p
    mutex = kernel32.CreateMutexW(None, False, "Local\\ChatTranslateDesktop")
    if mutex and ctypes.get_last_error() != 183:
        try:
            asyncio.run(main())
        except Exception as exc:
            log_err("fatal", exc)
            sys.exit(1)
