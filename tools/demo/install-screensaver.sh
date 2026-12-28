#!/usr/bin/env bash
# Install a clean, user-level KDE Plasma Wayland screensaver for ttfx.
#
# Installs a private copy of ttfx, the native Blood `ttfx-screensaver` control
# binary, Ravenwood art and swayidle (ext-idle-notify), writes a fullscreen
# Konsole profile/theme, registers a systemd user service that watches idle time
# and launches `ttfx screensaver` fullscreen, and enables it.
#
# Usage:
#   tools/demo/install-screensaver.sh
#   TTFX_IDLE_SECONDS=180 tools/demo/install-screensaver.sh
#   SWAYIDLE_BIN=/path/to/swayidle tools/demo/install-screensaver.sh
#
# Environment:
#   TTFX_BIN                 ttfx binary to install (default: target/ttfx-blood)
#   TTFX_SCREENSAVER_BIN     screensaver CLI binary (default: target/ttfx-screensaver)
#   TTFX_IDLE_SECONDS        idle seconds before launch (default: 300)
#   TTFX_HOLD_SECONDS        screensaver pass hold seconds (default: 3)
#   TTFX_SPEED               playback speed multiplier (default: 1)
#   TTFX_EFFECT              optional effect name (default: random each pass)
#   TTFX_EFFECT_ARGS         optional effect arguments (default: empty)
#   SWAYIDLE_BIN             existing swayidle binary; otherwise PATH or Fedora dnf/rpm2cpio fallback
#   TTFX_SCREENSAVER_ART     input art (default: docs/media/ravenwood.txt)
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
data="${XDG_DATA_HOME:-$HOME/.local/share}/ttfx-screensaver"
bin="$data/bin"
art_dir="$data/art"
state="${XDG_STATE_HOME:-$HOME/.local/state}/ttfx-screensaver"
config_dir="${XDG_CONFIG_HOME:-$HOME/.config}"
konsole_dir="${XDG_DATA_HOME:-$HOME/.local/share}/konsole"
systemd_dir="$config_dir/systemd/user"
local_bin="$HOME/.local/bin"

ttfx_bin="${TTFX_BIN:-$repo/target/ttfx-blood}"
screensaver_bin="${TTFX_SCREENSAVER_BIN:-$repo/target/ttfx-screensaver}"
art_src="${TTFX_SCREENSAVER_ART:-$repo/docs/media/ravenwood.txt}"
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
if [[ ! -x "$screensaver_bin" ]]; then
  echo "error: ttfx-screensaver binary not found/executable at $screensaver_bin" >&2
  echo "build it with: blood build ttfx_screensaver.main --release --opt 3 --lto full -o target/ttfx-screensaver" >&2
  exit 1
fi
if [[ ! -f "$art_src" ]]; then
  echo "error: screensaver art not found at $art_src" >&2
  exit 1
fi
if ! [[ "$idle_seconds" =~ ^[0-9]+$ ]] || (( idle_seconds < 5 )); then
  echo "error: TTFX_IDLE_SECONDS must be an integer >= 5" >&2
  exit 1
fi
if [[ "${XDG_SESSION_TYPE:-}" != "wayland" || "${XDG_CURRENT_DESKTOP:-}" != KDE* ]]; then
  echo "note: this installer targets KDE Plasma Wayland (detected XDG_SESSION_TYPE=${XDG_SESSION_TYPE:-unknown}, XDG_CURRENT_DESKTOP=${XDG_CURRENT_DESKTOP:-unknown})" >&2
fi
if ! command -v konsole >/dev/null 2>&1; then
  echo "error: konsole is required for the fullscreen terminal window" >&2
  exit 1
fi
if ! command -v systemctl >/dev/null 2>&1; then
  echo "error: systemctl (systemd user services) is required" >&2
  exit 1
fi

# Resolve swayidle: explicit binary, existing install, PATH, or Fedora package fallback.
swayidle_src="${SWAYIDLE_BIN:-}"
if [[ -z "$swayidle_src" && -x "$bin/swayidle" ]]; then
  swayidle_src="$bin/swayidle"
fi
if [[ -z "$swayidle_src" ]]; then
  swayidle_src="$(command -v swayidle 2>/dev/null || true)"
fi
tmp_rpm_dir=""
cleanup() {
  if [[ -n "$tmp_rpm_dir" ]]; then rm -rf "$tmp_rpm_dir"; fi
}
trap cleanup EXIT
if [[ -z "$swayidle_src" ]]; then
  if command -v dnf >/dev/null 2>&1 && command -v rpm2cpio >/dev/null 2>&1 && command -v cpio >/dev/null 2>&1; then
    tmp_rpm_dir="$(mktemp -d "${TMPDIR:-/tmp}/ttfx-swayidle.XXXXXX")"
    echo "swayidle not found; downloading Fedora swayidle package..."
    dnf -y -q download --destdir="$tmp_rpm_dir" swayidle >/dev/null
    rpm_file="$(find "$tmp_rpm_dir" -maxdepth 1 -name 'swayidle-*.rpm' | head -n 1)"
    if [[ -n "$rpm_file" ]]; then
      mkdir -p "$tmp_rpm_dir/root"
      (cd "$tmp_rpm_dir/root" && rpm2cpio "$rpm_file" | cpio -id --quiet 2>/dev/null)
      swayidle_src="$tmp_rpm_dir/root/usr/bin/swayidle"
    fi
  fi
fi
if [[ ! -x "$swayidle_src" ]]; then
  echo "error: swayidle not found. On Fedora: dnf download swayidle && rpm2cpio swayidle-*.rpm | cpio -idmv" >&2
  echo "       then rerun with SWAYIDLE_BIN=/path/to/usr/bin/swayidle" >&2
  exit 1
fi

mkdir -p "$bin" "$art_dir" "$state" "$konsole_dir" "$systemd_dir" "$local_bin"
if [[ "$ttfx_bin" != "$bin/ttfx" ]]; then install -m 0755 "$ttfx_bin" "$bin/ttfx"; fi
if [[ "$screensaver_bin" != "$local_bin/ttfx-screensaver" ]]; then install -m 0755 "$screensaver_bin" "$local_bin/ttfx-screensaver"; fi
if [[ "$swayidle_src" != "$bin/swayidle" ]]; then install -m 0755 "$swayidle_src" "$bin/swayidle"; fi
if [[ "$art_src" != "$art_dir/ravenwood.txt" ]]; then install -m 0644 "$art_src" "$art_dir/ravenwood.txt"; fi

cat > "$konsole_dir/TTFX-Screensaver.colorscheme" <<'EOF'
[Background]
Color=0,0,0

[BackgroundFaint]
Color=0,0,0

[BackgroundIntense]
Color=0,0,0

[Foreground]
Color=232,237,243

[ForegroundFaint]
Color=232,237,243

[ForegroundIntense]
Color=255,255,255

[Color0]
Color=0,0,0

[Color1]
Color=231,76,60

[Color2]
Color=46,204,113

[Color3]
Color=241,196,15

[Color4]
Color=52,152,219

[Color5]
Color=155,89,182

[Color6]
Color=26,188,156

[Color7]
Color=236,240,241

[Color8]
Color=127,140,141

[Color9]
Color=231,76,60

[Color10]
Color=46,204,113

[Color11]
Color=241,196,15

[Color12]
Color=52,152,219

[Color13]
Color=155,89,182

[Color14]
Color=26,188,156

[Color15]
Color=255,255,255
EOF

cat > "$data/config.env" <<EOF
TTFX_ART="$art_dir/ravenwood.txt"
TTFX_HOLD="$hold_seconds"
TTFX_SPEED="$speed"
TTFX_EFFECT="$effect"
TTFX_EFFECT_ARGS="$effect_args"
EOF

# Remove helper scripts left by earlier installer versions; the Blood CLI replaces them.
rm -f "$bin/run-inner" "$bin/start-screensaver.sh" "$bin/stop-screensaver.sh"

cat > "$data/swayidle.conf" <<EOF
timeout $idle_seconds $local_bin/ttfx-screensaver start resume $local_bin/ttfx-screensaver stop
lock $local_bin/ttfx-screensaver stop
before-sleep $local_bin/ttfx-screensaver stop
after-resume $local_bin/ttfx-screensaver stop
EOF

cat > "$systemd_dir/ttfx-screensaver.service" <<EOF
[Unit]
Description=TTFX fullscreen terminal screensaver (idle-triggered)
PartOf=graphical-session.target
After=graphical-session.target

[Service]
Type=simple
ExecStart=$bin/swayidle -C $data/swayidle.conf
ExecStop=$local_bin/ttfx-screensaver stop
Restart=on-failure
RestartSec=2
KillMode=process

[Install]
WantedBy=graphical-session.target
EOF

systemctl --user daemon-reload
systemctl --user reenable ttfx-screensaver.service >/dev/null 2>&1 || true
systemctl --user restart ttfx-screensaver.service

echo "ttfx screensaver installed and started."
echo "  idle trigger: ${idle_seconds}s"
echo "  service:      systemctl --user status ttfx-screensaver"
echo "  show now:     ttfx-screensaver start"
echo "  stop now:     ttfx-screensaver stop"
echo "  config:       $data/config.env"
echo "  idle config:  $data/swayidle.conf"
