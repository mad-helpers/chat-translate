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
from pathlib import Path
from urllib.parse import urlsplit

import psutil
import requests
from websockets.asyncio.client import connect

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
EN_WORD_RE = re.compile(r"[a-z]{2,}", re.I)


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
        app_st = initial.get("appState") or {}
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
                async with background if lang != "en" else nullcontext():
                    async with limits:
                        value = await asyncio.to_thread(translate_cached, provider, lang, body, cancel_ev)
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
                    app_st = msg.get("appState")
                    if isinstance(app_st, dict) and app_st.get("on"):
                        prewarm_provider(app_st.get("provider", ""))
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

        async def pulse():
            while True:
                await asyncio.sleep(3)
                await send("Runtime.evaluate", expression="globalThis.chatTranslationTick?.()", contextId=ctx)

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
