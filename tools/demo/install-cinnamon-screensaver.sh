#!/usr/bin/env bash
# SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
# SPDX-License-Identifier: MIT
# Install a clean, user-level Linux Mint Cinnamon (X11) screensaver for ttfx.
#
# Installs a private copy of ttfx, the Triple Moon ASCII art, a dedicated
# pure-black `TTFX-Screensaver` gnome-terminal profile, a Python idle/media-aware
# controller (`~/.local/bin/ttfx-screensaver`), and a systemd user service.
#
# Usage:
#   tools/demo/install-cinnamon-screensaver.sh
#   TTFX_IDLE_SECONDS=180 tools/demo/install-cinnamon-screensaver.sh
#
# Environment:
#   TTFX_BIN              ttfx binary to install (default: target/ttfx-blood)
#   TTFX_SCREENSAVER_ART  input art (default: tools/demo/art/triple-moon.txt)
#   TTFX_IDLE_SECONDS     idle seconds before launch (default: 300)
#   TTFX_HOLD_SECONDS     screensaver pass hold seconds (default: 3)
#   TTFX_SPEED            playback speed multiplier (default: 1)
#   TTFX_EFFECT           optional effect name (default: random each pass)
#   TTFX_EFFECT_ARGS      optional effect arguments (default: empty)
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
data="${XDG_DATA_HOME:-$HOME/.local/share}/ttfx-screensaver"
bin="$data/bin"
art_dir="$data/art"
state="${XDG_STATE_HOME:-$HOME/.local/state}/ttfx-screensaver"
config_dir="${XDG_CONFIG_HOME:-$HOME/.config}"
systemd_dir="$config_dir/systemd/user"
local_bin="$HOME/.local/bin"

ttfx_bin="${TTFX_BIN:-$repo/target/ttfx-blood}"
art_src="${TTFX_SCREENSAVER_ART:-$repo/tools/demo/art/triple-moon.txt}"
idle_seconds="${TTFX_IDLE_SECONDS:-300}"
hold_seconds="${TTFX_HOLD_SECONDS:-3}"
speed="${TTFX_SPEED:-1}"
effect="${TTFX_EFFECT:-}"
effect_args="${TTFX_EFFECT_ARGS:-}"

if [[ ! -x "$ttfx_bin" ]]; then
  echo "error: ttfx binary not found/executable at $ttfx_bin" >&2
  echo "build it with: blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood" >&2
  exit 1
fi
if [[ ! -f "$art_src" ]]; then
  echo "error: screensaver art not found at $art_src" >&2
  exit 1
fi
if ! [[ "$idle_seconds" =~ ^[0-9]+$ ]] || (( idle_seconds < 15 )); then
  echo "error: TTFX_IDLE_SECONDS must be an integer >= 15" >&2
  exit 1
fi
if [[ "${XDG_SESSION_TYPE:-}" != "x11" || "${XDG_CURRENT_DESKTOP:-}" != *Cinnamon* ]]; then
  echo "note: this installer targets Cinnamon on X11 (detected XDG_SESSION_TYPE=${XDG_SESSION_TYPE:-unknown}, XDG_CURRENT_DESKTOP=${XDG_CURRENT_DESKTOP:-unknown})" >&2
fi
for req in gnome-terminal dconf gdbus python3 systemctl; do
  if ! command -v "$req" >/dev/null 2>&1; then
    echo "error: $req is required for the Cinnamon screensaver installer" >&2
    exit 1
  fi
done

mkdir -p "$bin" "$art_dir" "$state" "$systemd_dir" "$local_bin"

art_name="$(basename "$art_src")"
art_dst="$art_dir/$art_name"
if [[ "$ttfx_bin" != "$bin/ttfx" ]]; then install -m 0755 "$ttfx_bin" "$bin/ttfx"; fi
if [[ "$art_src" != "$art_dst" ]]; then install -m 0644 "$art_src" "$art_dst"; fi

# Configure a dedicated pure-black gnome-terminal profile (`TTFX-Screensaver`).
profile_uuid="77f80000-0000-4000-8000-77f800000001"
profile_base="/org/gnome/terminal/legacy/profiles:"
profile_path="$profile_base/:$profile_uuid"

python3 - "$profile_uuid" "$profile_base" <<'PY'
import ast, subprocess, sys

uuid, base = sys.argv[1], sys.argv[2]
cur = subprocess.run(
    ["dconf", "read", f"{base}/list"],
    capture_output=True, text=True, check=False,
).stdout.strip()
try:
    profiles = ast.literal_eval(cur) if cur else []
    if not isinstance(profiles, list):
        profiles = []
except Exception:
    profiles = []
if uuid not in profiles:
    profiles.append(uuid)
    formatted = "[" + ", ".join(f"'{p}'" for p in profiles) + "]"
    subprocess.run(["dconf", "write", f"{base}/list", formatted], check=True)
PY

dconf write "$profile_path/visible-name" "'TTFX-Screensaver'"
dconf write "$profile_path/use-theme-colors" "false"
dconf write "$profile_path/background-color" "'rgb(0,0,0)'"
dconf write "$profile_path/foreground-color" "'rgb(245,245,255)'"
dconf write "$profile_path/scrollbar-policy" "'never'"
dconf write "$profile_path/cursor-blink-mode" "'off'"
dconf write "$profile_path/audible-bell" "false"

cat > "$data/config.env" <<EOF
# Triple Moon blood-ttfx screensaver configuration
TTFX_ART=$art_dst
TTFX_HOLD=$hold_seconds
TTFX_SPEED=$speed
TTFX_IDLE_SECONDS=$idle_seconds
# Optional: pin a specific effect (leave empty to cycle randomly across all 37 effects)
TTFX_EFFECT=$effect
TTFX_EFFECT_ARGS=$effect_args
EOF

cat > "$local_bin/ttfx-screensaver" <<'PY'
#!/usr/bin/env python3
import os, signal, subprocess, sys, time
from pathlib import Path

DATA = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local/share")) / "ttfx-screensaver"
STATE = Path(os.environ.get("XDG_STATE_HOME") or (Path.home() / ".local/state")) / "ttfx-screensaver"
CONFIG = DATA / "config.env"
TTFX = DATA / "bin/ttfx"
PIDFILE = Path(os.environ.get("XDG_RUNTIME_DIR") or "/tmp") / "ttfx-screensaver.pid"
UNIT = "ttfx-screensaver.service"


def load_cfg():
    cfg = {
        "TTFX_ART": str(DATA / "art/triple-moon.txt"),
        "TTFX_HOLD": "3",
        "TTFX_SPEED": "1",
        "TTFX_IDLE_SECONDS": "300",
        "TTFX_EFFECT": "",
        "TTFX_EFFECT_ARGS": "",
    }
    if CONFIG.exists():
        for raw in CONFIG.read_text(errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            cfg[k.strip()] = v.strip().strip('"').strip("'")
    return cfg


def reap_children():
    while True:
        try:
            pid, _ = os.waitpid(-1, os.WNOHANG)
            if pid == 0:
                break
        except ChildProcessError:
            break


def is_running():
    reap_children()
    if not PIDFILE.exists():
        return None
    try:
        pid = int(PIDFILE.read_text().strip())
        stat = Path(f"/proc/{pid}/stat").read_text(errors="ignore")
        rparen = stat.rfind(")")
        if rparen != -1:
            state = stat[rparen + 2 : rparen + 3]
            if state == "Z":
                PIDFILE.unlink(missing_ok=True)
                return None
        os.kill(pid, 0)
        return pid
    except Exception:
        PIDFILE.unlink(missing_ok=True)
        return None


def start_now():
    if is_running():
        return 0
    if not TTFX.exists():
        print(f"ttfx-screensaver: binary not found at {TTFX}", file=sys.stderr)
        return 1
    cfg = load_cfg()
    ttfx_cmd = [
        str(TTFX),
        "screensaver",
        "--input-file",
        cfg["TTFX_ART"],
        "--hold",
        cfg["TTFX_HOLD"],
        "--speed",
        cfg["TTFX_SPEED"],
    ]
    if cfg["TTFX_EFFECT"]:
        ttfx_cmd.extend(cfg["TTFX_EFFECT"].split())
        if cfg["TTFX_EFFECT_ARGS"]:
            ttfx_cmd.extend(cfg["TTFX_EFFECT_ARGS"].split())

    env = os.environ.copy()
    env.setdefault("DISPLAY", ":0")
    cmd = [
        "gnome-terminal",
        "--profile=TTFX-Screensaver",
        "--full-screen",
        "--hide-menubar",
        "--wait",
        "--",
    ] + ttfx_cmd
    STATE.mkdir(parents=True, exist_ok=True)
    with open(STATE / "screensaver.log", "a") as log_f:
        p = subprocess.Popen(cmd, env=env, stdout=log_f, stderr=log_f, start_new_session=True)
    PIDFILE.write_text(str(p.pid))
    return 0


def stop_now():
    pid = is_running()
    if pid:
        try:
            os.killpg(os.getpgid(pid), signal.SIGTERM)
        except Exception:
            try:
                os.kill(pid, signal.SIGTERM)
            except Exception:
                pass
    PIDFILE.unlink(missing_ok=True)
    reap_children()
    return 0


def get_idle_ms():
    try:
        r = subprocess.run(
            [
                "gdbus", "call", "--session",
                "--dest", "org.cinnamon.Muffin.IdleMonitor",
                "--object-path", "/org/cinnamon/Muffin/IdleMonitor/Core",
                "--method", "org.cinnamon.Muffin.IdleMonitor.GetIdletime",
            ],
            capture_output=True, text=True, timeout=3,
        )
        # output looks like: (uint64 1234,)
        parts = r.stdout.strip().strip("()").rstrip(",").split()
        if len(parts) >= 2 and parts[-1].isdigit():
            return int(parts[-1])
        return 0
    except Exception:
        return 0


def is_inhibited_or_playing():
    # 1. Check Cinnamon/GNOME SessionManager idle inhibitor (flag 8 = INHIBIT_IDLE)
    #    Set automatically by Chrome/Firefox/VLC/MPV during YouTube, Netflix, video calls, etc.
    try:
        r = subprocess.run(
            [
                "gdbus", "call", "--session",
                "--dest", "org.gnome.SessionManager",
                "--object-path", "/org/gnome/SessionManager",
                "--method", "org.gnome.SessionManager.IsInhibited", "8",
            ],
            capture_output=True, text=True, timeout=2,
        )
        if "true" in r.stdout.lower():
            return True
    except Exception:
        pass

    # 2. Don't fight Cinnamon's lock screen if already locked
    try:
        r = subprocess.run(
            [
                "gdbus", "call", "--session",
                "--dest", "org.cinnamon.ScreenSaver",
                "--object-path", "/org/cinnamon/ScreenSaver",
                "--method", "org.cinnamon.ScreenSaver.GetActive",
            ],
            capture_output=True, text=True, timeout=2,
        )
        if "true" in r.stdout.lower():
            return True
    except Exception:
        pass

    # 3. Check session MPRIS players for active playback
    try:
        r = subprocess.run(
            ["busctl", "--user", "list", "--no-legend"],
            capture_output=True, text=True, timeout=2,
        )
        for line in r.stdout.splitlines():
            parts = line.strip().split()
            if parts and parts[0].startswith("org.mpris.MediaPlayer2."):
                st = subprocess.run(
                    [
                        "busctl", "--user", "get-property",
                        parts[0], "/org/mpris/MediaPlayer2",
                        "org.mpris.MediaPlayer2.Player", "PlaybackStatus",
                    ],
                    capture_output=True, text=True, timeout=2,
                )
                if "Playing" in st.stdout:
                    return True
    except Exception:
        pass

    # 4. Check for any active, uncorked PipeWire/PulseAudio playback stream
    try:
        env = os.environ.copy()
        env["LC_ALL"] = "C"
        r = subprocess.run(
            ["pactl", "list", "sink-inputs"],
            capture_output=True, text=True, timeout=2, env=env,
        )
        if "Corked: no" in r.stdout:
            return True
    except Exception:
        pass

    return False


def run_daemon():
    while True:
        reap_children()
        cfg = load_cfg()
        try:
            threshold_ms = max(15, int(cfg.get("TTFX_IDLE_SECONDS", "300"))) * 1000
        except ValueError:
            threshold_ms = 300_000

        idle_ms = get_idle_ms()
        running = is_running()
        if not running and idle_ms >= threshold_ms:
            if not is_inhibited_or_playing():
                start_now()
        elif running and (idle_ms < 2000 or is_inhibited_or_playing()):
            stop_now()
        time.sleep(2)


def main():
    arg = sys.argv[1] if len(sys.argv) > 1 else "start"
    if arg in ("start", "show"):
        return start_now()
    if arg == "stop":
        return stop_now()
    if arg == "daemon":
        return run_daemon()
    if arg == "status":
        return subprocess.call(["systemctl", "--user", "status", UNIT, "--no-pager"])
    if arg == "restart":
        stop_now()
        return subprocess.call(["systemctl", "--user", "restart", UNIT])
    if arg == "log":
        logp = STATE / "screensaver.log"
        if logp.exists():
            print(logp.read_text(errors="ignore")[-4000:])
        return 0
    print("usage: ttfx-screensaver [start|stop|status|restart|log|daemon]")
    return 1


if __name__ == "__main__":
    sys.exit(main())
PY
chmod 0755 "$local_bin/ttfx-screensaver"

cat > "$systemd_dir/ttfx-screensaver.service" <<'EOF'
[Unit]
Description=Triple Moon blood-ttfx fullscreen screensaver idle watcher (Cinnamon)
After=graphical-session.target

[Service]
Type=simple
ExecStart=%h/.local/bin/ttfx-screensaver daemon
ExecStop=%h/.local/bin/ttfx-screensaver stop
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now ttfx-screensaver.service
systemctl --user restart ttfx-screensaver.service

echo "ttfx Cinnamon screensaver installed and started."
echo "  art:          $art_dst"
echo "  idle trigger: ${idle_seconds}s"
echo "  service:      systemctl --user status ttfx-screensaver"
echo "  show now:     ttfx-screensaver start"
echo "  stop now:     ttfx-screensaver stop"
echo "  config:       $data/config.env"
