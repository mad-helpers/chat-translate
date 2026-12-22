import ctypes
import os
import subprocess
import sys
from pathlib import Path

import psutil

DIR = Path(__file__).resolve().parent
T3 = Path(os.environ["LOCALAPPDATA"]) / "Programs/t3code/T3 Code (Beta).exe"
AGY = Path(os.environ["LOCALAPPDATA"]) / "Programs/Antigravity/Antigravity.exe"


def running(binary):
    for proc in psutil.process_iter(["exe"]):
        exe = proc.info["exe"]
        if not exe:
            continue
        try:
            if binary.samefile(exe):
                return True
        except OSError:
            if Path(exe) == binary:
                return True
    return False


if __name__ == "__main__":
    binary, app, name = (T3, "t3code", "T3 Code") if len(sys.argv) > 1 and sys.argv[1] == "t3" else (AGY, "Antigravity", "Antigravity")
    title = name + " + Translate"
    if not binary.is_file():
        ctypes.windll.user32.MessageBoxW(0, f"Could not find {name} at {binary}", title, 0x100040)
        sys.exit(1)
    subprocess.Popen([sys.executable, str(DIR / "bridge.py")], cwd=DIR, creationflags=subprocess.CREATE_NO_WINDOW)
    if not running(binary):
        subprocess.Popen([str(binary), "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0"], cwd=binary.parent)
    else:
        from bridge import targets
        if app not in targets().values():
            message = f"To enable ChatTranslate, finish your active tasks, fully quit {name}, and relaunch it with this shortcut. Nothing was interrupted."
            ctypes.windll.user32.MessageBoxW(0, message, title, 0x100040)
