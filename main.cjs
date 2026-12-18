const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  globalShortcut,
  Tray,
  Menu,
  session,
  screen,
} = require("electron");
const fs = require("node:fs"),
  p = require("node:path"),
  crypto = require("node:crypto"),
  { spawn } = require("node:child_process"),
  { DatabaseSync } = require("node:sqlite");
const test = !app.isPackaged && process.env.ECHO_TEST;
if (test) app.setPath("userData", test);
const root = app.getPath("userData"),
  dir = p.join(root, "Audio"),
  bin = p.join(app.isPackaged ? process.resourcesPath : __dirname, "runtime");
fs.mkdirSync(dir, { recursive: true });
let w,
  tray,
  db,
  state = {},
  mini = false,
  old,
  job,
  keys = "",
  conflicts = [],
  tmp;
const send = (...a) =>
  w && !w.isDestroyed() && w.webContents.send("event", ...a);
const id = () => crypto.randomUUID(),
  check = (b) => {
    if (!b) throw Error("Invalid request or file");
  };
const audio = (k) => {
  check(/^[a-f0-9]{64}$/.test(k));
  return p.join(dir, k + ".wav");
};
const options = () => state.opt || {};
function register() {
  const o = options(),
    list = o.disabled
      ? []
      : [
          ["stop", o.stop],
          ["mute", o.muteKey],
          ...(state.sounds || [])
            .filter((s) => !s.trash)
            .map((s) => [
              s.id,
              s.keys?.[o.profile || "Default"],
              (s.mode || o.mode) === "Hold",
            ]),
        ];
  const sig = JSON.stringify(list);
  if (sig === keys) return conflicts;
  keys = sig;
  globalShortcut.unregisterAll();
  conflicts = [];
  const held = new Set();
  for (let [action, key, hold] of list)
    if (key) {
      try {
        check(
          typeof key === "string" &&
            key.length < 60 &&
            /^(?:(?:Ctrl|Alt|Shift|Super)\+)*(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|num[0-9]|Space)$/.test(
              key,
            ),
        );
        check(
          globalShortcut.register(key, () => {
            if (held.has(action)) return;
            send("key", action);
            if (hold) {
              held.add(action);
              let k = key.split("+").pop(),
                vk =
                  k === "Space"
                    ? 32
                    : k.startsWith("num")
                      ? 96 + Number(k.slice(3))
                      : k.length === 1
                        ? k.charCodeAt(0)
                        : 111 + Number(k.slice(1));
              const c = spawn(p.join(bin, "release.exe"), [String(vk)], {
                windowsHide: true,
              });
              c.on("error", () => send("status", "Hold shortcut unavailable"));
              c.on("close", () => {
                held.delete(action);
                send("release", action);
              });
            }
          }),
        );
      } catch {
        conflicts.push(key);
      }
    }
  return conflicts;
}
function save() {
  db.prepare("INSERT OR REPLACE INTO settings VALUES(1,?)").run(
    JSON.stringify(state),
  );
  w.setAlwaysOnTop(mini || !!options().top);
  return register();
}
const allowed = /\.(mp3|wav|ogg|flac|m4a|aac|opus|mp4|webm|mov)$/i,
  files = new Map();
function scan(paths) {
  let out = [];
  function walk(f) {
    if (!/^[a-z]:\\/i.test(f) || out.length >= 2000) return;
    let info = fs.lstatSync(f);
    if (info.isSymbolicLink()) return;
    if (info.isDirectory()) {
      for (const n of fs.readdirSync(f)) walk(p.join(f, n));
    } else if (info.isFile() && allowed.test(f)) {
      let token = id();
      files.set(token, f);
      out.push({ token, name: p.parse(f).name });
    }
  }
  paths.forEach(walk);
  return out;
}
function terminate(c) {
  if (!c?.pid || c.exitCode !== null) return;
  const killer = spawn(
    p.join(process.env.SystemRoot, "System32", "taskkill.exe"),
    ["/PID", String(c.pid), "/T", "/F"],
    { windowsHide: true },
  );
  killer.on("error", () => c.kill());
}
function run(j, name, args) {
  return new Promise((resolve, reject) => {
    if (j.cancel) return reject(Error("Cancelled"));
    let c = (j.child = spawn(p.join(bin, name + ".exe"), args, {
        cwd: j.path,
        windowsHide: true,
      })),
      output = "",
      err = "";
    const timer = setTimeout(() => terminate(c), 600000);
    c.stdout.on("data", (d) => {
      output = (output + d).slice(-2000000);
      let m = String(d).match(/(\d+\.?\d*%)/);
      if (m) send("status", "Downloading " + m[1]);
    });
    c.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    c.on("error", reject);
    c.on("close", (code) => {
      clearTimeout(timer);
      if (j.cancel || code)
        reject(
          Error(
            j.cancel ? "Cancelled" : err.slice(-460) || "Processing failed",
          ),
        );
      else resolve(output);
    });
  });
}
async function processFile(a) {
  check(!job);
  const j = (job = { path: fs.mkdtempSync(p.join(tmp, "task-")) });
  try {
    let input,
      meta = {};
    let filters = [];
    if (a.edit) {
      input = audio(a.edit);
      const { start, end, pitch, speed, fadeIn, fadeOut, volume, reverse } =
        a.fx;
      check(
        [start, end, pitch, speed, fadeIn, fadeOut, volume].every(
          Number.isFinite,
        ) &&
          end > start &&
          start >= 0 &&
          end <= 601 &&
          Math.abs(pitch) <= 12 &&
          speed >= 0.5 &&
          speed <= 2,
      );
      const ratio = 2 ** (pitch / 12),
        tempo = Math.sqrt(speed / ratio);
      let f = ["atrim=start=" + start + ":end=" + end, "asetpts=PTS-STARTPTS"];
      if (reverse) f.push("areverse");
      if (pitch)
        f.push("asetrate=" + Math.round(48000 * ratio), "aresample=48000");
      if (tempo !== 1) f.push("atempo=" + tempo, "atempo=" + tempo);
      if (fadeIn) f.push("afade=t=in:d=" + fadeIn);
      if (fadeOut)
        f.push(
          "afade=t=out:st=" +
            Math.max(0, (end - start) / speed - fadeOut) +
            ":d=" +
            fadeOut,
        );
      f.push("volume=" + volume);
      filters = ["-af", f.join(",")];
    } else if (a.url) {
      let u = new URL(a.url);
      check(
        ["http:", "https:"].includes(u.protocol) &&
          !u.username &&
          !u.password &&
          !u.port &&
          u.hostname.includes(".") &&
          u.href.length < 4096,
      );
      const ips = await require("node:dns").promises.lookup(u.hostname, {
        all: true,
        family: 4,
      });
      if (!(
        ips.length &&
        ips.every(
          (x) =>
            !/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[78]\d|9\d|1[01]\d|12[0-7]))\./.test(
              x.address,
            ),
        )
      ))
        throw Error("Use a public media URL. Local addresses are blocked.");
      send("status", "Reading public media…");
      await run(j, "yt-dlp", [
        "--ignore-config",
        "--no-playlist",
        "--playlist-end",
        "1",
        "--no-plugin-dirs",
        "--no-js-runtimes",
        "--no-cache-dir",
        "--force-ipv4",
        "--socket-timeout",
        "15",
        "--retries",
        "1",
        "--max-filesize",
        "300M",
        "--ffmpeg-location",
        bin,
        "--newline",
        "--write-info-json",
        "-f",
        "bestaudio/best",
        "-o",
        "source.%(ext)s",
        "--",
        u.href,
      ]);
      const names = fs.readdirSync(j.path);
      const m = JSON.parse(
        fs.readFileSync(p.join(j.path, "source.info.json"), "utf8"),
      );
      meta = {
        name: m.title,
        creator: m.uploader || m.artist,
        duration: m.duration,
        thumb: /^https:\/\//.test(m.thumbnail) ? m.thumbnail : "",
      };
      const file = names.find(
        (n) => /^source\.[a-z0-9]+$/i.test(n) && !n.endsWith(".part"),
      );
      if (!file) throw Error("No playable public audio found (300 MB limit).");
      input = p.join(j.path, file);
    } else if (a.token) {
      input = files.get(a.token);
      check(input && fs.lstatSync(input).isFile());
    } else {
      check(a.bytes instanceof Uint8Array && a.bytes.length < 300000000);
      input = p.join(j.path, "input");
      fs.writeFileSync(input, a.bytes);
    }
    send("status", "Processing audio…");
    const format = a.export || "wav";
    check(["wav", "mp3", "ogg"].includes(format));
    const target = p.join(j.path, "out." + format);
    await run(j, "ffmpeg", [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-protocol_whitelist",
      "file,pipe",
      "-format_whitelist",
      "wav,mp3,ogg,flac,mov,mp4,m4a,3gp,3g2,mj2,aac,matroska,webm",
      "-i",
      input,
      "-map",
      "0:a:0",
      ...filters,
      "-map_metadata",
      "-1",
      "-t",
      "600.1",
      "-ac",
      "2",
      "-ar",
      "48000",
      target,
    ]);
    const data = fs.readFileSync(target);
    if (data.length <= 78 || data.length > 115201000)
      throw Error("Use a clip between 1 ms and 10 minutes.");
    if (a.export) {
      const dest = await dialog.showSaveDialog(w, {
        defaultPath: "Echo." + format,
        filters: [{ name: format, extensions: [format] }],
      });
      if (!dest.canceled) {
        check(
          !dest.filePath.toLowerCase().startsWith(dir.toLowerCase() + p.sep),
        );
        fs.copyFileSync(target, dest.filePath);
      }
      return !dest.canceled;
    }
    let hash = crypto.createHash("sha256").update(data).digest("hex");
    if (!fs.existsSync(audio(hash))) fs.renameSync(target, audio(hash));
    return { ...meta, hash };
  } finally {
    job = null;
    fs.rmSync(j.path, { recursive: true, force: true, maxRetries: 3 });
  }
}
function pack(board) {
  let sounds = board
    ? state.sounds.filter((x) => x.board === board && !x.trash)
    : state.sounds;
  let content = {
    sounds,
    boards: board ? state.boards.filter((x) => x.id === board) : state.boards,
    opt: board ? undefined : state.opt,
  };
  return {
    ...content,
    audio: [...new Set(sounds.flatMap((s) => [s.hash, s.original]))],
  };
}
async function archive(a) {
  if (a.restore) {
    let r = await dialog.showOpenDialog(w, {
      filters: [{ name: "ECHO", extensions: ["echo"] }],
    });
    if (r.canceled) return;
    const src = new DatabaseSync(r.filePaths[0], { readOnly: true });
    try {
      let data = JSON.parse(
        src.prepare("SELECT data FROM manifest").get().data,
      );
      check(Array.isArray(data.sounds) && Array.isArray(data.boards));
      for (const s of [...data.sounds, ...data.boards])
        check(
          typeof s.id === "string" &&
            typeof s.name === "string" &&
            s.name.length < 1024,
        );
      for (const hash of new Set(
        data.sounds.flatMap((s) => [s.hash, s.original]),
      )) {
        check(Array.isArray(data.audio));
        let f = audio(hash),
          bytes = src
            .prepare("SELECT bytes FROM clips WHERE hash=?")
            .get(hash).bytes;
        check(
          crypto.createHash("sha256").update(bytes).digest("hex") === hash &&
            Buffer.from(bytes.slice(0, 4)).toString() === "RIFF",
        );
        if (!fs.existsSync(f)) fs.writeFileSync(f, bytes, { flag: "wx" });
      }
      for (const s of data.sounds)
        check(
          Array.isArray(s.wave) &&
            s.wave.length <= 2048 &&
            s.wave.every(Number.isFinite) &&
            Number.isFinite(s.duration) &&
            typeof s.keys === "object" &&
            typeof s.color === "string" &&
            (!s.thumb || typeof s.thumb === "string"),
        );
      if (data.opt)
        check(
          Array.isArray(data.opt.profiles) &&
            data.opt.profiles.every((x) => typeof x === "string") &&
            Number.isFinite(data.opt.limit),
        );
      return data;
    } finally {
      src.close();
    }
  }
  let r = await dialog.showSaveDialog(w, { defaultPath: "ECHO.echo" });
  if (r.canceled) return;
  if (fs.existsSync(r.filePath))
    throw Error("Use a new filename for your pack.");
  const out = new DatabaseSync(r.filePath),
    data = pack(a.board);
  try {
    out.exec(
      "BEGIN; CREATE TABLE manifest(data TEXT); CREATE TABLE clips(hash TEXT PRIMARY KEY,bytes BLOB)",
    );
    out.prepare("INSERT INTO manifest VALUES(?)").run(JSON.stringify(data));
    for (let k of data.audio)
      out
        .prepare("INSERT INTO clips VALUES(?,?)")
        .run(k, fs.readFileSync(audio(k)));
    out.exec("COMMIT");
  } finally {
    out.close();
  }
  return true;
}
async function handle(e, op, a) {
  check(
    e.sender === w.webContents && e.senderFrame === w.webContents.mainFrame,
  );
  switch (op) {
    case "capture":
      if (a === true) {
        keys = "";
        globalShortcut.unregisterAll();
      } else register();
      return;
    case "load":
      return {
        state,
        dir,
        conflicts,
        startup: app.getLoginItemSettings().openAtLogin,
      };
    case "save":
      check(Array.isArray(a.sounds) && Array.isArray(a.boards) && a.opt);
      state = a;
      return save();
    case "read":
      return fs.promises.readFile(audio(a));
    case "drop":
      check(Array.isArray(a));
      return scan(a);
    case "pick": {
      const r = await dialog.showOpenDialog(w, {
        defaultPath: options().from,
        properties: a ? ["openDirectory"] : ["openFile", "multiSelections"],
        filters: [
          {
            name: "Audio and video",
            extensions: "mp3 wav ogg flac m4a aac opus mp4 webm mov".split(" "),
          },
        ],
      });
      return scan(r.filePaths);
    }
    case "from":
      return (await dialog.showOpenDialog(w, { properties: ["openDirectory"] }))
        .filePaths[0];
    case "archive":
      return archive(a);
    case "convert":
      return processFile(a);
    case "cancel":
      if (job) {
        job.cancel = true;
        terminate(job.child);
      }
      return;
    case "size":
      return fs
        .readdirSync(dir)
        .reduce((n, k) => n + fs.statSync(p.join(dir, k)).size, 0);
    case "clean": {
      check(!job);
      const used = pack().audio;
      for (let f of fs.readdirSync(dir))
        if (/^[a-f0-9]{64}\.wav$/.test(f) && !used.includes(f.slice(0, -4)))
          fs.unlinkSync(p.join(dir, f));
      return session.defaultSession.clearCache();
    }
    case "startup":
      check(typeof a === "boolean");
      app.setLoginItemSettings({ openAtLogin: a });
      return;
    case "window":
      if (a === "min") w.minimize();
      if (a === "max") w.isMaximized() ? w.unmaximize() : w.maximize();
      if (a === "close") w.close();
      if (a === "mini") {
        if (w.isMaximized()) w.unmaximize();
        mini = !mini;
        if (mini) {
          old = w.getBounds();
          w.setMinimumSize(340, 220);
          w.setSize(490, 396);
        } else {
          w.setMinimumSize(900, 600);
          w.setBounds(old);
        }
        w.setAlwaysOnTop(mini || !!options().top);
        return mini;
      }
      return;
    default:
      throw Error("Unknown operation");
  }
}
function show() {
  if (w.isMinimized()) w.restore();
  w.show();
  w.focus();
}
if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(() => {
    tmp = p.join(root, "scratch");
    fs.mkdirSync(tmp, { recursive: true });
    for (let f of fs.readdirSync(tmp))
      if (/^task-[a-z0-9]{6}$/i.test(f))
        fs.rmSync(p.join(tmp, f), { recursive: true, force: true });
    db = new DatabaseSync(p.join(root, "echo.db"));
    db.exec(
      "CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,data TEXT)",
    );
    state = JSON.parse(
      db.prepare("SELECT data FROM settings WHERE id=1").get()?.data || "{}",
    );
    let bounds = JSON.parse(
      fs.existsSync(p.join(root, "bounds.json"))
        ? fs.readFileSync(p.join(root, "bounds.json"))
        : '{"width":1280,"height":800}',
    );
    if (
      !screen
        .getAllDisplays()
        .some(
          (d) =>
            bounds.x >= d.bounds.x &&
            bounds.x < d.bounds.x + d.bounds.width &&
            bounds.y >= d.bounds.y &&
            bounds.y < d.bounds.y + d.bounds.height,
        )
    ) {
      delete bounds.x;
      delete bounds.y;
    }
    let icon = p.join(__dirname, "echo.ico");
    w = new BrowserWindow({
      ...bounds,
      frame: false,
      minWidth: 900,
      minHeight: 600,
      icon,
      backgroundColor: "#090a0d",
      alwaysOnTop: !!options().top,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        preload: p.join(__dirname, "preload.cjs"),
      },
    });
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    session.defaultSession.setPermissionRequestHandler((web, perm, cb, d) =>
      cb(
        web === w.webContents &&
          perm === "media" &&
          d.mediaTypes?.every((t) => t === "audio"),
      ),
    );
    ipcMain.handle("echo", handle);
    w.loadFile("index.html");
    tray = new Tray(icon);
    tray.setToolTip("ECHO");
    tray.on("click", show);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open ECHO", click: show },
        { label: "Stop all", click: () => send("key", "stop") },
        { label: "Quit", click: () => app.quit() },
      ]),
    );
    w.on("minimize", () => {
      if (options().tray) w.hide();
    });
    w.on("close", () => {
      fs.writeFileSync(
        p.join(root, "bounds.json"),
        JSON.stringify(mini ? old : w.getNormalBounds()),
      );
      terminate(job?.child);
    });
    app.on("second-instance", show);
    register();
  });
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());
