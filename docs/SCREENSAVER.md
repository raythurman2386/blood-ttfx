# KDE Plasma Wayland screensaver setup

`tools/demo/install-screensaver.sh` installs a clean, user-level fullscreen ttfx
screensaver on Fedora KDE Plasma Wayland without touching system files or needing sudo.

It uses:

- **swayidle** (Fedora package, `ext-idle-notify-v1`) to watch real Wayland idle time;
- a dedicated **Konsole** fullscreen window with hidden menubar/toolbars/tabbar, no
  transparency and a black `TTFX-Screensaver` color scheme;
- `ttfx screensaver -i ravenwood.txt` with a different random effect each pass;
- a native **Blood** control CLI (`ttfx-screensaver`, built from `host/screensaver`) that
  starts/stops the Konsole window, tails the log, and talks to systemd — no helper shell
  scripts;
- a **systemd user service** (`ttfx-screensaver.service`) enabled in `graphical-session.target` (starts after the Plasma Wayland environment is ready, including after reboot).

On idle, the screensaver opens fullscreen. Pressing any key exits ttfx; mouse movement or
clicks dismiss it too via SGR mouse reporting (`\x1b[?1003h\x1b[?1006h`), with mouse modes
disabled and stale input drained on exit. A lock/suspend event or `ttfx-screensaver stop`
also stops the Konsole process cleanly. No desktop configuration or KDE lock-screen files
are changed.

Media playback awareness: before launching, `ttfx-screensaver start` checks session MPRIS
players (`PlaybackStatus == Playing`), active PipeWire/Pulse sink-inputs (`pactl list short
sink-inputs`), and KDE PowerDevil idle inhibitors. If media is playing it delays, rechecks
every 10 seconds, and launches only after about 30 seconds of quiet (cancelled by user
activity/`stop`). This keeps browser video sites such as YouTube and Netflix from being
covered while playing.

## Install / update

Build both binaries first (Blood 0.0.28 + Clang 16+):

```sh
blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
blood build ttfx_screensaver.main --release --opt 3 --lto full -o target/ttfx-screensaver
tools/demo/install-screensaver.sh
```

Defaults: 300 s idle trigger, 3 s hold, speed 1, random effect each pass, Ravenwood ASCII
art. Override at install time:

```sh
TTFX_IDLE_SECONDS=180 TTFX_HOLD_SECONDS=2 TTFX_EFFECT=waves tools/demo/install-screensaver.sh
TTFX_EFFECT=waves TTFX_EFFECT_ARGS='--wave-count 2' tools/demo/install-screensaver.sh
```

If `swayidle` is not installed, the script uses it from `PATH`, an existing
`~/.local/share/ttfx-screensaver/bin/swayidle`, `SWAYIDLE_BIN`, or downloads/extracts the
Fedora RPM locally with `dnf download` + `rpm2cpio` (no root required).

Installed paths:

```text
~/.local/share/ttfx-screensaver/
  bin/ttfx, bin/swayidle
  art/ravenwood.txt, config.env, swayidle.conf
~/.local/share/konsole/TTFX-Screensaver.colorscheme
~/.config/systemd/user/ttfx-screensaver.service
~/.local/bin/ttfx-screensaver
~/.local/state/ttfx-screensaver/screensaver.log
```

## Commands

`ttfx-screensaver` is only the service controller. To run a single effect or the native
terminal screensaver directly, use the effect CLI (`ttfx <effect> ...` or
`ttfx screensaver -i FILE ...`); the repo build is `./target/ttfx-blood`, and
`./tools/install-cli.sh` installs it as `ttfx` on PATH.

```sh
ttfx-screensaver start     # show the screensaver now
ttfx-screensaver stop      # close it if running
ttfx-screensaver status    # systemd user service status
ttfx-screensaver restart   # reload swayidle after editing swayidle.conf / config.env
ttfx-screensaver log       # last lines of the Konsole/ttfx log
systemctl --user kill --signal=SIGUSR1 ttfx-screensaver.service  # test idle trigger now
```

Edit `~/.local/share/ttfx-screensaver/config.env` to change art/hold/speed/effect, then
`ttfx-screensaver restart`. Edit `swayidle.conf` to change the idle timeout, then restart.

## Uninstall

```sh
systemctl --user disable --now ttfx-screensaver.service
rm -f ~/.config/systemd/user/ttfx-screensaver.service \
      ~/.local/bin/ttfx-screensaver \
      ~/.local/share/konsole/TTFX-Screensaver.colorscheme
rm -rf ~/.local/share/ttfx-screensaver ~/.local/state/ttfx-screensaver
systemctl --user daemon-reload
```

This is a screensaver, not a lock screen. Configure KDE's own screen locking separately if
you want authentication after idle; the service stops its Konsole window on lock/suspend.

---

# Linux Mint Cinnamon (X11) screensaver setup

`tools/demo/install-cinnamon-screensaver.sh` installs a user-level fullscreen ttfx
screensaver on Cinnamon (X11) without touching system files or needing sudo.

It uses:

- `org.cinnamon.Muffin.IdleMonitor.GetIdletime` (via `gdbus`) to watch real X11 idle time;
- a dedicated pure-black `TTFX-Screensaver` **gnome-terminal** profile (no scrollbar, no
  cursor blink, no audible bell, black `#000000` background);
- `ttfx screensaver` with `tools/demo/art/triple-moon.txt` by default (override via
  `TTFX_SCREENSAVER_ART`) and a different random effect each pass;
- a Python controller at `~/.local/bin/ttfx-screensaver` (`start`, `stop`, `status`,
  `restart`, `log`, `daemon`);
- a **systemd user service** (`ttfx-screensaver.service`) enabled in `default.target`.

Pressing any key or moving/clicking the mouse exits `ttfx` immediately (via SGR mouse
reporting), and the daemon also stops the terminal on activity. Before launching, the
daemon checks `org.gnome.SessionManager.IsInhibited(8)` (idle inhibit),
`org.cinnamon.ScreenSaver.GetActive` (lock screen), active MPRIS players
(`PlaybackStatus == Playing`), and uncorked PipeWire/PulseAudio playback streams
(`pactl list sink-inputs`) so it will not interrupt videos, calls, or games.

## Install / update (Cinnamon)

Build the `ttfx` binary first (Blood 0.0.28 + Clang 16+):

```sh
blood build ttfx_cli.main --release --opt 3 --lto full -o target/ttfx-blood
tools/demo/install-cinnamon-screensaver.sh
```

Defaults: 300 s idle trigger, 3 s hold, speed 1, random effect each pass,
`tools/demo/art/triple-moon.txt`. Override at install time:

```sh
TTFX_IDLE_SECONDS=180 TTFX_HOLD_SECONDS=2 TTFX_EFFECT=waves tools/demo/install-cinnamon-screensaver.sh
TTFX_SCREENSAVER_ART=docs/media/ravenwood.txt tools/demo/install-cinnamon-screensaver.sh
```

Installed paths:

```text
~/.local/share/ttfx-screensaver/
  bin/ttfx
  art/<art-filename>, config.env
~/.config/systemd/user/ttfx-screensaver.service
~/.local/bin/ttfx-screensaver
~/.local/state/ttfx-screensaver/screensaver.log
```

## Commands (Cinnamon)

```sh
ttfx-screensaver start     # show the screensaver now
ttfx-screensaver stop      # close it if running
ttfx-screensaver status    # systemd user service status
ttfx-screensaver restart   # reload daemon after editing config.env
ttfx-screensaver log       # tail the screensaver log
```

## Uninstall (Cinnamon)

```sh
systemctl --user disable --now ttfx-screensaver.service
rm -f ~/.config/systemd/user/ttfx-screensaver.service \
      ~/.local/bin/ttfx-screensaver
rm -rf ~/.local/share/ttfx-screensaver ~/.local/state/ttfx-screensaver
systemctl --user daemon-reload
```
