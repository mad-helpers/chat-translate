"""Windows desktop companion with persistent SQLite translation cache, DPAPI provider config, and usage tracking."""
import asyncio
import ctypes
import json
import os
import re
import sqlite3
import subprocess
import sys
import threading
import time
import weakref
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
    cli_options,
    EFFORTS,
    FA,
    FORMATTED,
    MODELS,
    PRIVATE,
    ZH,
    is_already_target,
    is_invariant_passthrough,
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
limits = asyncio.Semaphore(3)
background = asyncio.Semaphore(1)
MAX_CACHE_ROWS = 20000
PRELOAD_ROWS = 4000
LOG_FILE = PRIVATE / "bridge.log"
ERROR_CODES = {"tokens", "language", "sensitive", "size", "CLI", "incomplete", "auth", "timeout", "url", "model", "conflict"}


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


def usage_report(path: Path) -> dict:
    """Local counters only. Antigravity reports cache reads separately from input."""
    report = {"lifetime": [], "daily": []}
    if not path.is_file():
        return report
    con = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    try:
        coverage = con.execute("SELECT 1 FROM sqlite_master WHERE name='usage_coverage'").fetchone()
        # A previous build can still write the same day's counters. Never infer its reporting coverage.
        daily = """SELECT d.*, CASE WHEN d.calls=c.tracked THEN c.measured END AS measured,
                              CASE WHEN d.calls=c.tracked THEN c.cache_reported END AS cache_reported
                   FROM usage_daily d LEFT JOIN usage_coverage c USING(day,provider,lane)""" if coverage else "SELECT * FROM usage_daily"
        for key, query in (
            ("lifetime", "SELECT provider, calls, cache_hits, input_tokens, cached_tokens, output_tokens FROM usage ORDER BY provider"),
            ("daily", daily + """
                         WHERE day BETWEEN date('now','localtime','-89 days') AND date('now','localtime')
                         ORDER BY day DESC, provider, lane"""),
        ):
            if key == "daily" and not con.execute("SELECT 1 FROM sqlite_master WHERE name='usage_daily'").fetchone():
                continue
            for row in con.execute(query):
                total = row["input_tokens"] + (row["cached_tokens"] if row["provider"] == "Antigravity" else 0)
                report[key].append(dict(row, total_input=total))
        return report
    finally:
        con.close()


def usage_history(path: Path) -> dict:
    """Only send local calendar totals to the panel, including returned retries."""
    days = {}
    empty = dict(calls=0, promptCalls=0, rejected=0, tokens=0, cached=0, output=0, measured=0, cacheReported=0)
    report = usage_report(path)
    for row in report["daily"]:
        day, provider = row["day"], row["provider"]
        daily = days.setdefault(day, dict(empty, day=day, providers={}))
        by_provider = daily["providers"].setdefault(provider, dict(empty, provider=provider))
        for counts in (daily, by_provider):
            counts["calls"] += row["calls"]
            if row["lane"] == "prompt":
                counts["promptCalls"] += row["calls"]
            counts["rejected"] += row["rejected"]
            counts["tokens"] += row["total_input"] + row["output_tokens"]
            counts["cached"] += row["cached_tokens"]
            counts["output"] += row["output_tokens"]
            if row.get("measured") is None:
                counts["measured"] = counts["cacheReported"] = None
            elif counts["measured"] is not None:
                counts["measured"] += row["measured"]
                counts["cacheReported"] += row["cache_reported"]
    for day in days.values():
        day["providers"] = list(day["providers"].values())
    today = time.strftime("%Y-%m-%d")
    # Keep the tokenizer's vocabulary out of the resident bridge and the translation path.
    try:
        worker = subprocess.run([sys.executable, str(HOME / "token_counts.py"), str(path), today],
                                capture_output=True, timeout=12, check=True, creationflags=subprocess.CREATE_NO_WINDOW)
        pairs = json.loads(worker.stdout)
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        log_err("token_counts", exc)
        pairs = None
    return {"ok": True, "today": today, "days": list(days.values()), "pairs": pairs}


class Store:
    """Crash-safe SQLite store for translations, UI state, per-thread views, and token usage."""

    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._path = path
        self._history_lock = threading.Lock()
        self._history = None
        self._revision = 0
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
            CREATE TABLE IF NOT EXISTS usage_daily (
                day TEXT, provider TEXT, lane TEXT,
                calls INTEGER, rejected INTEGER, input_tokens INTEGER, cached_tokens INTEGER, output_tokens INTEGER,
                PRIMARY KEY (day, provider, lane)
            );
            CREATE TABLE IF NOT EXISTS usage_coverage (
                day TEXT, provider TEXT, lane TEXT,
                tracked INTEGER, measured INTEGER, cache_reported INTEGER,
                PRIMARY KEY (day, provider, lane)
            );
        """)
        self._db.commit()

    def history(self):
        # Both apps share one snapshot. Never hold the translation lock while counting tokens.
        with self._history_lock:
            with self._lock:
                version = (self._revision, self._db.execute("PRAGMA data_version").fetchone()[0],
                           time.strftime("%Y-%m-%d"))
            if self._history and self._history[0] == version:
                return self._history[1]
            result = usage_history(self._path)
            if result["pairs"] is not None:
                self._history = (version, result)
            return result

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
        with self._lock, self._db:
            self._revision += 1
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

    def record_usage(self, provider: str, usage: dict, chars_in: int, chars_out: int, cache_hits: int = 0,
                     *, lane=None, rejected=False):
        now = int(time.time())
        calls = 0 if cache_hits and not usage else 1
        inp, cached, out = (usage.get(k) for k in ("input_tokens", "cached_tokens", "output_tokens"))
        if provider != "Antigravity" and cached is not None and (inp is None or cached > inp):
            cached = None
        measured = inp is not None and out is not None and (provider != "Antigravity" or cached is not None)
        tokens = (inp or 0, cached or 0, out or 0)
        with self._lock, self._db:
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
                provider, calls, cache_hits, *tokens, chars_in, chars_out, now,
            ))
            if lane and calls:
                self._revision += 1
                key = (time.strftime("%Y-%m-%d", time.localtime(now)), provider, lane)
                self._db.execute("""
                    INSERT INTO usage_daily VALUES(?, ?, ?, 1, ?, ?, ?, ?)
                    ON CONFLICT(day, provider, lane) DO UPDATE SET
                        calls = calls + 1, rejected = rejected + excluded.rejected,
                        input_tokens = input_tokens + excluded.input_tokens,
                        cached_tokens = cached_tokens + excluded.cached_tokens,
                        output_tokens = output_tokens + excluded.output_tokens
                """, (*key, int(rejected), *tokens))
                self._db.execute("""
                    INSERT INTO usage_coverage VALUES(?, ?, ?, 1, ?, ?)
                    ON CONFLICT(day, provider, lane) DO UPDATE SET
                        tracked = tracked + 1, measured = measured + excluded.measured,
                        cache_reported = cache_reported + excluded.cache_reported
                """, (*key, int(measured), int(measured and cached is not None)))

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
_prompt_locks = weakref.WeakValueDictionary()
_inflight_lock = threading.Lock()
_inflight_reply: dict[tuple[str, str], threading.Event] = {}
MARK_RE = re.compile(r"⟦[SEB]⟧")
ALL_MARK_RE = re.compile(r"⟦[PSEB]⟧")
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
    if "/" in src:
        # Older cache entries could preserve the suffix while translating the owner.
        paths = sorted(m[0] for m in FORMATTED.finditer(src) if m["relative"])
        if paths and paths != sorted(m[0] for m in FORMATTED.finditer(dst) if m["relative"]):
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
    if (lang == "fa" and not FA.search(plain)) or (lang == "zh" and not ZH.search(plain)):
        # A translated sibling can satisfy the provider's language check for the entire batch.
        return is_invariant_passthrough(src, dst)
    return True


def _valid_fa_pair(src: str, dst: str) -> bool:
    return _valid_pair(src, dst, "fa")


def _translate_measured(provider, lang, body, retries=2, on_partial=None, block_sensitive: bool = True):
    store = get_store()

    lane = "prompt" if lang == "en" else "reply"

    def record_rejection(usage, chars_in, chars_out):
        store.record_usage(provider, usage, chars_in, chars_out, lane=lane, rejected=True)

    translated, usage = translate_meta(provider, lang, body, retries=retries,
                                       on_rejected=record_rejection, on_partial=on_partial,
                                       block_sensitive=block_sensitive)
    if not usage.get("skipped"):
        store.record_usage(provider, usage, usage.get("chars_in", len(body)),
                           usage.get("chars_out", len(translated)), lane=lane)
    return translated


def _translate_reply_batch(provider: str, lang: str, missing: list[str], cancel: threading.Event | None = None,
                           block_sensitive: bool = True) -> list[str]:
    """Keep good blocks and bound recovery across the whole batch, including failed child calls."""
    remaining = 4

    def run(parts):
        nonlocal remaining
        if cancel is not None and cancel.is_set():
            raise ValueError("timeout")
        if not remaining:
            raise ValueError("incomplete")
        remaining -= 1
        salvaged = {}

        def keep_partial(pairs, usage, chars_in, chars_out):
            valid = [(s, v) for s, v in pairs if _valid_pair(s, v, lang)]
            get_store().record_usage(provider, usage, chars_in, chars_out, lane="reply", rejected=not valid)
            if valid:
                get_store().put_pairs(lang, valid, provider)
                salvaged.update(valid)

        try:
            translated = _translate_measured(
                provider, lang, "\n⟦P⟧\n".join(parts), 2 if len(missing) == 1 else 1,
                on_partial=keep_partial if len(parts) > 1 else None,
                block_sensitive=block_sensitive,
            )
            values = [v.strip() for v in translated.split("⟦P⟧")]
            if len(values) != len(parts):
                raise ValueError("incomplete")
        except ValueError as err:
            if str(err) == "partial" and salvaged:
                bad = [src for src in parts if src not in salvaged]
                if bad:
                    salvaged.update(zip(bad, run(bad)))
                return [salvaged[src] for src in parts]
            code = str(err)
            if code == "CLI" and remaining >= 1 and (cancel is None or not cancel.is_set()):
                return run(parts)
            if remaining < 2 or len(parts) == 1 or code not in ("incomplete", "tokens", "language", "sensitive", "timeout"):
                raise
            mid = len(parts) // 2
            return run(parts[:mid]) + run(parts[mid:])

        good = [(src, val) for src, val in zip(parts, values) if _valid_pair(src, val, lang)]
        if not good:
            if remaining < 2 or len(parts) == 1:
                raise ValueError("incomplete")
            mid = len(parts) // 2
            return run(parts[:mid]) + run(parts[mid:])
        get_store().put_pairs(lang, good, provider)
        result = dict(good)
        bad = [src for src in parts if src not in result]
        if bad:
            result.update(zip(bad, run(bad)))
        return [result[src] for src in parts]

    return run(missing)


def translate_cached(provider: str, lang: str, body: str, cancel: threading.Event | None = None,
                     block_sensitive: bool = True) -> str:
    lang = sanitize_lang(lang)
    st = get_store()
    if lang != "en":
        parts = body.split("\n⟦P⟧\n")
        raw_cached = st.lookup(lang, parts)
        cached = {src: dst for src, dst in raw_cached.items() if _valid_pair(src, dst, lang)}
        passthrough = {p: p for p in parts if p not in cached and is_already_target(p, lang)}
        if cached:
            st.record_usage(provider, {}, 0, 0, cache_hits=sum(1 for p in parts if p in cached))
        cached.update(passthrough)
        # Deduplicate concurrent reply blocks across bg_pretranslate, foreground tabs, and apps (wait-before-claim).
        while True:
            missing = list(dict.fromkeys(p for p in parts if p not in cached))
            if not missing:
                break
            wait_events = []
            claimed = []
            done = threading.Event()
            with _inflight_lock:
                for p in missing:
                    ev = _inflight_reply.get((lang, p))
                    if ev is not None:
                        wait_events.append((p, ev))
                if not wait_events:
                    for p in missing:
                        _inflight_reply[(lang, p)] = done
                        claimed.append(p)
            if wait_events:
                for _, ev in wait_events:
                    while not ev.wait(0.1):
                        if cancel is not None and cancel.is_set():
                            raise ValueError("timeout")
                refreshed = st.lookup(lang, [p for p, _ in wait_events])
                found = {s: d for s, d in refreshed.items() if _valid_pair(s, d, lang)}
                if found:
                    cached.update(found)
                    st.record_usage(provider, {}, 0, 0, cache_hits=len(found))
                continue
            try:
                cached.update(zip(claimed, _translate_reply_batch(provider, lang, claimed, cancel, block_sensitive=block_sensitive)))
            finally:
                with _inflight_lock:
                    for p in claimed:
                        if _inflight_reply.get((lang, p)) is done:
                            del _inflight_reply[(lang, p)]
                done.set()
            break
        return "\n⟦P⟧\n".join(cached[p] for p in parts)

    # Both windows can submit the same draft before the first result reaches SQLite.
    with _store_lock:
        guard = _prompt_locks.setdefault((provider, body), threading.Lock())
    with guard:
        hit = st.get(lang, body)
        if hit is not None:
            st.record_usage(provider, {}, 0, 0, cache_hits=1)
            return hit
        if cancel is not None and cancel.is_set():
            raise ValueError("timeout")
        translated = _translate_measured(provider, lang, body, block_sensitive=block_sensitive)
        st.put_pairs(lang, [(body, translated)], provider)
        return translated


async def _pretranslate_messages(messages, entry, provider, lang, cancel, can_run, block_sensitive: bool = True):
    """Batch one watched conversation at a time and retry failures once after a cooldown."""
    retry = entry.setdefault("retry", {})
    now = time.time()
    sources = {}
    for mid, text in messages:
        if mid in entry["seen"] or retry.get(mid, 0) > now:
            continue
        sources[mid] = [part for block in md_to_blocks(text) if not is_already_target(block, lang)
                        for part in _split_long_block(block) if part and not is_already_target(part, lang)]
    if not sources:
        return []
    parts = list(dict.fromkeys(part for group in sources.values() for part in group))
    cached = await asyncio.to_thread(get_store().lookup, lang, parts)
    missing = [part for part in parts if not _valid_pair(part, cached.get(part), lang)]
    seeded = []
    failed = set()
    while missing:
        batch = [missing.pop(0)]
        size = len(batch[0])
        marks = len(MARK_RE.findall(batch[0]))
        while (missing and size + len(missing[0]) + 5 <= 3200
               and marks + len(MARK_RE.findall(missing[0])) <= 48 and len(batch) < 16):
            size += len(missing[0]) + 5
            marks += len(MARK_RE.findall(missing[0]))
            batch.append(missing.pop(0))
        try:
            async with background, limits:
                if cancel.is_set() or not can_run():
                    return seeded
                result = await asyncio.to_thread(translate_cached, provider, lang, "\n⟦P⟧\n".join(batch), cancel,
                                                 block_sensitive=block_sensitive)
            seeded.extend(zip(batch, (v.strip() for v in result.split("⟦P⟧")), strict=True))
        except Exception as err:
            log_err("bg_pretranslate", err)
            failed.update(batch)
            break
    for mid, group in sources.items():
        if failed.intersection(group):
            if mid not in retry:
                retry[mid] = time.time() + 30
                continue
        elif missing and not set(group).isdisjoint(missing):
            continue
        entry["seen"].add(mid)
        retry.pop(mid, None)
    return seeded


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
        active[url] = app, app_st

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
                    # Foreground requests never queue behind watched background threads; CLI lanes serialize per provider.
                    async with limits:
                        value = await asyncio.to_thread(
                            translate_cached, provider, clean_lang, body, cancel_ev,
                            block_sensitive=bool(app_st.get("blockSensitive", True)),
                        )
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

        async def handle_store(msg):
            kind = msg.get("type")
            req_id = msg.get("id")
            try:
                if kind == "save":
                    new_st = msg.get("appState")
                    if isinstance(new_st, dict):
                        app_st.update(new_st)
                        if app_st.get("on"):
                            prewarm_provider(app_st.get("provider") or ("Codex" if app == "t3code" else "Antigravity"))
                    await asyncio.to_thread(st.save_state, app, msg)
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
                elif kind == "usage" and type(req_id) is int:
                    summary = await asyncio.to_thread(st.history)
                    await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, summary]) + ")", contextId=ctx)
                elif kind == "cliOptions" and type(req_id) is int:
                    catalog = await asyncio.to_thread(cli_options)
                    result = {"ok": True, "catalog": catalog, "efforts": EFFORTS, "providers": public_provider_info()}
                    await send("Runtime.evaluate", expression="globalThis.chatStoreResult?.(" + json.dumps([req_id, result]) + ")", contextId=ctx)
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
                        msg.get("efforts"),
                        msg.get("previousCustom"),
                    )
                    if app_st.get("on"):
                        prewarm_provider(app_st.get("provider") or ("Codex" if app == "t3code" else "Antigravity"))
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
                    if kind == "saveConfig" and str(error) == "conflict":
                        err_body["providers"] = await asyncio.to_thread(public_provider_info)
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
                    cooling = {mid for mid, until in entry.get("retry", {}).items() if until > time.time()}
                    msgs = await asyncio.to_thread(_bg_new_messages, app, tid, entry["wm"], entry["seen"] | cooling)

                    def can_run():
                        return (not tx_workers and tid != active_thread and app_st.get("on")
                                and app_st.get("mode", "smart") != "manual"
                                and app_st.get("provider", provider) == provider
                                and sanitize_lang(app_st.get("targetLang") or "fa") == target_lang)

                    seeded = await _pretranslate_messages(
                        msgs, entry, provider, target_lang, cancel_ev, can_run,
                        block_sensitive=bool(app_st.get("blockSensitive", True)),
                    )
                    if seeded and not cancel_ev.is_set():
                        await send(
                            "Runtime.evaluate",
                            expression="globalThis.chatCacheSeed?.(" + json.dumps([target_lang, seeded], ensure_ascii=False) + ")",
                            contextId=ctx,
                        )
            finally:
                bg_busy = False

        async def pulse():
            while True:
                await asyncio.sleep(1)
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

        async def dispatch(data):
            p = data.get("params", {})
            if data.get("method") != "Runtime.bindingCalled" or p.get("executionContextId") != ctx:
                return
            name = p.get("name")
            payload_str = p.get("payload", "")
            if name == "chatStore" and len(payload_str) < 500000:
                try:
                    msg = json.loads(payload_str)
                except ValueError:
                    return
                if not isinstance(msg, dict):
                    return
                # Apply state changes in arrival order, even during a burst of cache reads.
                if msg.get("type") in ("save", "activeThread"):
                    await handle_store(msg)
                    return
                if len(store_workers) >= 16:
                    await asyncio.wait(store_workers, return_when=asyncio.FIRST_COMPLETED)
                worker = asyncio.create_task(handle_store(msg))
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
                await dispatch(early)
            queued.clear()
            async for event in ws:
                data = json.loads(event)
                p = data.get("params", {})
                if data.get("method") == "Page.frameNavigated" and "parentId" not in p["frame"]:
                    break
                await dispatch(data)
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
            current = sorted(app for app, st in active.values())
            if current != previous:
                status.write_text(json.dumps({"pid": os.getpid(), "connected": current}))
                previous = current
            reap_idle_workers()
        except Exception as exc:
            log_err("main_loop", exc)
        await asyncio.sleep(3 if endpoints else 4)


if __name__ == "__main__":
    if sys.argv[1:] == ["--usage"]:
        print(json.dumps(usage_report(PRIVATE / "cache.db"), indent=2))
        sys.exit(0)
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
