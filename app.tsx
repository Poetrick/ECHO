import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  Heart,
  History,
  Download,
  Trash2,
  Settings2,
  Plus,
  Search,
  LayoutGrid,
  List,
  Play,
  Pause,
  Square,
  Repeat,
  Volume2,
  VolumeX,
  Headphones,
  Mic,
  MicOff,
  Folder,
  Link,
  Upload,
  ChevronDown,
  SlidersHorizontal,
  Ellipsis,
  Minus,
  Maximize2,
  X,
  PanelsTopLeft,
  Music2,
  Gamepad2,
  Radio,
  Zap,
  Star,
  Sparkles,
  Disc3,
  Undo2,
  Redo2,
  Scissors,
  ArrowUp,
  ArrowDown,
  Check,
  RotateCcw,
  Copy,
  Keyboard,
  MonitorSpeaker,
  Command,
  Cloud,
  Film,
  Camera,
  ArrowUpDown,
  FolderPlus,
  RefreshCw,
} from "lucide-react";
const api = (window as any).echo,
  call = api.call,
  uid = () => crypto.randomUUID(),
  icons = [
    AudioLines,
    Music2,
    Gamepad2,
    Radio,
    Zap,
    Star,
    Sparkles,
    Disc3,
    Heart,
    Mic,
    Folder,
  ],
  colors = ["#9c8cff", "#65e6cf", "#ffad72", "#f581ac", "#74baff", "#edce6d"];
const nav = [
    "All Sounds",
    "Favorites",
    "Recently Played",
    "Downloads",
    "Trash",
  ],
  navIcons = [LayoutGrid, Heart, History, Download, Trash2],
  modes = ["Restart", "Once", "Toggle", "Hold", "Overlap", "Loop"];
const defaults = {
  profile: "Default",
  profiles: ["Default"],
  mode: "Restart",
  limit: 12,
  master: 0.8,
  monitor: 1,
  send: 0.8,
  local: true,
  accent: "#8b7cff",
  size: 210,
  motion: 1,
  theme: "Dark",
  buffer: "interactive",
  sort: "Newest",
  stop: "Ctrl+Shift+Space",
  muteKey: "Ctrl+Shift+M",
};
let o: any = { ...defaults },
  sounds: any[] = [],
  boards: any[] = [],
  board = nav[0],
  query = "",
  modal = "",
  target: any,
  mini = false,
  selected: string[] = [],
  conflicts = [],
  locationPath = "",
  startup = false,
  devices: MediaDeviceInfo[] = [],
  message = "",
  timer,
  tab = 0,
  settings = "General",
  busy = false,
  status = "",
  cancel = false,
  rec: MediaRecorder,
  stream: MediaStream,
  recorded: Uint8Array,
  drag = "",
  section = 0,
  dirty = 0;
let redraw = () => {},
  last: any,
  voices: any[] = [],
  serial = 0,
  muted = false,
  loop = false,
  micMuted = false,
  micStream: MediaStream,
  micNode,
  recordNode,
  recordMeter,
  cache = new Map(),
  pending = new Map();
const ctx = new AudioContext({
    latencyHint: JSON.parse(localStorage.buffer || '"interactive"'),
  }),
  master = ctx.createGain(),
  monitor = ctx.createGain(),
  transmit = ctx.createGain(),
  pass = ctx.createGain(),
  outMeter = ctx.createAnalyser(),
  micMeter = ctx.createAnalyser(),
  localBus = ctx.createMediaStreamDestination(),
  remoteBus = ctx.createMediaStreamDestination();
function limiter(bus) {
  let c = ctx.createDynamicsCompressor();
  c.threshold.value = -4;
  c.knee.value = 3;
  c.ratio.value = 20;
  c.attack.value = 0.002;
  c.release.value = 0.13;
  c.connect(bus);
  return c;
}
master.connect(outMeter);
master.connect(monitor).connect(limiter(localBus));
const remoteLimit = limiter(remoteBus);
master.connect(transmit).connect(remoteLimit);
pass.connect(remoteLimit);
const local = new Audio(),
  remote = new Audio();
local.srcObject = localBus.stream;
remote.srcObject = remoteBus.stream;
function gains() {
  master.gain.value = muted ? 0 : o.master;
  monitor.gain.value = o.local ? o.monitor : 0;
  transmit.gain.value = o.secondary ? o.send : 0;
  pass.gain.value = micMuted || !o.secondary ? 0 : 1;
}
function note(s) {
  message = String(s)
    .replace(/^.*?Error: /, "")
    .replace(/^Error invoking remote method .*?Error: /, "");
  clearTimeout(timer);
  timer = setTimeout(() => {
    message = "";
    redraw();
  }, 5200);
  redraw();
}
window.onunhandledrejection = (e) => note(e.reason);
async function refresh() {
  devices = await navigator.mediaDevices.enumerateDevices();
  redraw();
}
async function route() {
  gains();
  remote.pause();
  try {
    await (local as any).setSinkId(o.output || "");
  } catch {
    await (local as any).setSinkId("");
    note("Output unavailable. Using Windows default.");
  }
  await local.play();
  await refresh();
  if (o.secondary) {
    if (o.secondary === o.output || o.secondary === (local as any).sinkId) {
      note("Choose two different outputs");
      return;
    }
    try {
      await (remote as any).setSinkId(o.secondary);
      await remote.play();
    } catch {
      note("Secondary output unavailable. Check Audio settings.");
    }
  }
}
function micOff() {
  micStream?.getTracks().forEach((t) => t.stop());
  micStream = null;
  micNode?.disconnect();
  redraw();
}
async function microphone() {
  if (micStream) return micOff();
  if (!o.secondary || remote.paused)
    return note("Select a working secondary output first.");
  const d = devices.find((x) => x.deviceId === o.input);
  if (/cable|voicemeeter/i.test(d?.label || ""))
    return note("Choose a physical microphone to avoid feedback.");
  await ctx.resume();
  micStream = await getMic();
  await refresh();
  if (/cable|voicemeeter/i.test(micStream.getAudioTracks()[0].label)) {
    micOff();
    return note("Virtual input blocked to avoid feedback.");
  }
  micNode = ctx.createMediaStreamSource(micStream);
  micNode.connect(pass);
  micNode.connect(micMeter);
  redraw();
}
function getMic() {
  return navigator.mediaDevices.getUserMedia({
    audio: o.input ? { deviceId: { exact: o.input } } : true,
    video: false,
  });
}
let saveTimer;
function persist(immediate = true) {
  gains();
  redraw();
  const version = ++dirty;
  clearTimeout(saveTimer);
  function write() {
    saveTimer = null;
    call("save", { opt: o, sounds, boards }).then((r) => {
      if (
        version === dirty &&
        JSON.stringify(conflicts) !== JSON.stringify(r)
      ) {
        conflicts = r;
        redraw();
        if (r.length) note("Shortcut unavailable: " + r.join(", "));
      }
    });
  }
  if (immediate) write();
  else saveTimer = setTimeout(write, 160);
}
window.addEventListener("beforeunload", () => {
  if (saveTimer) persist();
});
function set(k, v) {
  o[k] = v;
  if (["secondary", "input"].includes(k)) micOff();
  if (["secondary", "output"].includes(k)) route();
  if (k === "buffer") localStorage.buffer = JSON.stringify(v);
  persist(!["master", "send", "monitor", "size", "motion"].includes(k));
}
async function decode(hash): Promise<AudioBuffer> {
  if (cache.has(hash)) return cache.get(hash);
  if (!pending.has(hash))
    pending.set(
      hash,
      call("read", hash)
        .then((data) =>
          ctx.decodeAudioData(
            data.buffer.slice(
              data.byteOffset,
              data.byteOffset + data.byteLength,
            ),
          ),
        )
        .then((b) => {
          while (
            cache.size &&
            [...cache.values()].reduce((n, x) => n + x.length, 0) + b.length >
              12000000
          )
            cache.delete(cache.keys().next().value);
          cache.set(hash, b);
          return b;
        })
        .finally(() => pending.delete(hash)),
    );
  return pending.get(hash);
}
function peaks(b, n = 160) {
  let arr = [],
    channels = Array.from({ length: b.numberOfChannels }, (_, i) =>
      b.getChannelData(i),
    );
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (
      let j = Math.floor((i * b.length) / n);
      j < ((i + 1) * b.length) / n;
      j++
    )
      for (let ch of channels) v = Math.max(v, Math.abs(ch[j]));
    arr.push(v);
  }
  return arr;
}
const time = (n = 0, prec = false) =>
  Math.floor(n / 60) +
  ":" +
  String(Math.floor(n % 60)).padStart(2, "0") +
  (prec ? "." + String(Math.floor(n * 1000) % 1000).padStart(3, "0") : "");
function position(v) {
  if (!v) return 0;
  let t = v.offset + (v.paused ? 0 : ctx.currentTime - v.at);
  return v.loop ? t % v.b.duration : Math.min(t, v.b.duration);
}
function detach(v) {
  if (v.src) {
    v.src.onended = null;
    v.src.stop();
    v.src.disconnect();
    v.src = null;
  }
}
function remove(v) {
  detach(v);
  v.g.disconnect();
  voices = voices.filter((x) => x !== v);
  redraw();
}
function start(v, t = 0) {
  detach(v);
  v.offset = t;
  v.at = ctx.currentTime;
  v.paused = false;
  const node = (v.src = ctx.createBufferSource());
  node.buffer = v.b;
  node.loop = v.loop;
  node.connect(v.g);
  node.onended = () => remove(v);
  node.start(0, t);
  redraw();
}
function pause(v) {
  if (!v) return;
  if (v.paused) return start(v, v.offset);
  v.offset = position(v);
  v.paused = true;
  detach(v);
  redraw();
}
function stopAll() {
  serial++;
  pendingPlays.clear();
  voices.slice().forEach(remove);
  redraw();
}
let pendingPlays = new Map();
function stopSound(s) {
  pendingPlays.delete(s.id);
  voices.filter((v) => v.s.id === s.id).forEach(remove);
}
async function play(s, preview = false, t = 0) {
  if (!s || s.trash) return;
  ctx.resume();
  const mode = preview ? "Restart" : s.mode || o.mode,
    prev = voices.find((v) => v.s.id === s.id),
    ticket = ++serial;
  if (mode === "Once" && (prev || pendingPlays.has(s.id))) return;
  if (mode !== "Overlap") {
    stopSound(s);
    if (prev && mode === "Toggle") return;
  }
  pendingPlays.set(s.id, ticket);
  let b;
  try {
    b = await decode(s.hash);
  } catch (e) {
    pendingPlays.delete(s.id);
    throw e;
  }
  if (
    !pendingPlays.has(s.id) ||
    (mode !== "Overlap" && pendingPlays.get(s.id) !== ticket)
  )
    return;
  if (mode !== "Overlap" && pendingPlays.get(s.id) === ticket)
    pendingPlays.delete(s.id);
  while (voices.length >= Math.max(1, o.limit)) remove(voices[0]);
  let g = ctx.createGain();
  g.gain.value = s.vol ?? 1;
  g.connect(preview ? monitor : master);
  const v = { s, b, g, loop: !preview && (loop || mode === "Loop"), preview };
  voices.push(v);
  start(v, t);
  if (!preview) {
    last = s;
    s.count = (s.count || 0) + 1;
    s.recent = Date.now();
    persist(false);
  }
}
function live() {
  return voices.filter((v) => !v.preview).at(-1);
}
function Wave({
  data,
  v,
  seek,
  height = 40,
  color = "var(--accent)",
  an = null,
  markers = null,
}: any) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let c = ref.current,
      g = c.getContext("2d"),
      frame,
      buf = new Uint8Array(1024);
    function paint() {
      const W = c.clientWidth,
        H = height;
      if (!W) return;
      c.width = W * 2;
      c.height = H * 2;
      g.scale(2, 2);
      let ratio = v ? position(v) / v.b.duration : 0;
      if (an) {
        an.getByteTimeDomainData(buf);
        data = Array.from(buf, (x) => Math.abs(x - 128) / 128);
      }
      if (!data?.length) return;
      let n = Math.min(data.length, Math.floor(W / 3)),
        max = Math.max(0.0001, ...data);
      for (let i = 0; i < n; i++) {
        let h = Math.max(
          2,
          (Math.max(
            ...data.slice(
              Math.floor((i * data.length) / n),
              Math.ceil(((i + 1) * data.length) / n),
            ),
          ) /
            max) *
            (H - 3),
        );
        g.fillStyle = color.startsWith("var") ? o.accent : color;
        g.globalAlpha =
          an || i / n <= ratio ? 1 : v?.paused || v?.src ? 0.34 : 0.83;
        g.beginPath();
        g.roundRect((i * W) / n, (H - h) / 2, Math.max(1, W / n - 1.35), h, 2);
        g.fill();
      }
      if (markers) {
        let [a, b] = markers;
        g.globalAlpha = 0.55;
        g.fillStyle = "#080813";
        g.fillRect(0, 0, W * a, H);
        g.fillRect(W * b, 0, W * (1 - b), H);
        g.globalAlpha = 1;
        g.fillStyle = o.accent;
        for (let x of markers) g.fillRect(x * W - 2, 0, 4, H);
      }
      if (v || an) frame = requestAnimationFrame(paint);
    }
    paint();
    let ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      paint();
    });
    ro.observe(c);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [data, v, an, color, height, markers, o.accent]);
  return (
    <canvas
      ref={ref}
      style={{ height, cursor: seek ? "pointer" : "" }}
      onClick={(e) => {
        if (seek) {
          e.stopPropagation();
          seek(e.nativeEvent.offsetX / e.currentTarget.clientWidth);
        }
      }}
    />
  );
}
function Meter({ node }) {
  const r = useRef<HTMLMeterElement>(null);
  useEffect(() => {
    let b = new Float32Array(512),
      f = setInterval(() => {
        node.getFloatTimeDomainData(b);
        r.current.value = Math.max(...b, ...b.map((x) => -x));
      }, 55);
    return () => clearInterval(f);
  }, [node]);
  return <meter ref={r} max="1" />;
}
function Btn({
  icon: I,
  title,
  fn,
  active = false,
  children = null,
  cls = "",
}: any) {
  return (
    <button
      title={title}
      aria-label={title}
      className={cls + (!children ? " icon" : "") + (active ? " active" : "")}
      onClick={(e) => {
        e.stopPropagation();
        fn(e);
      }}
    >
      {I && <I />}
      {children}
    </button>
  );
}
const range = (v, change, max = 1, min = 0, step = 0.01) => (
  <input
    type="range"
    min={min}
    max={max}
    step={step}
    value={v}
    onChange={(e) => change(+e.target.value)}
  />
);
const select = (v, values, change) => (
  <select value={v || ""} onChange={(e) => change(e.target.value)}>
    {values.map((x) =>
      Array.isArray(x) ? (
        <option key={x[0]} value={x[0]}>
          {x[1]}
        </option>
      ) : (
        <option key={x}>{x}</option>
      ),
    )}
  </select>
);
function open(m, t = null) {
  modal = m;
  target = t;
  redraw();
}
function close() {
  if (busy) return;
  voices.filter((v) => v.preview).forEach(remove);
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  recordNode?.disconnect();
  recorded = null;
  lastBuffer = null;
  peakData = null;
  open("");
}
function go(id) {
  board = id;
  selected = [];
  query = "";
  close();
}
function boardSelect(v, fn) {
  return select(
    v,
    [["", "Unassigned"], ...boards.map((b) => [b.id, b.name])],
    fn,
  );
}
function Key({ value, change }: any) {
  let [listen, L] = useState(false);
  useEffect(() => {
    if (listen) {
      call("capture", true);
      return () => {
        call("capture", false);
      };
    }
  }, [listen]);
  return (
    <div className="row">
      <button
        aria-label={value || "Assign"}
        className={conflicts.includes(value) ? "danger" : ""}
        onClick={() => L(true)}
        onBlur={() => L(false)}
        onKeyDown={(e) => {
          if (!listen) return;
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") return L(false);
          let k = e.code.replace(/^Key|^Digit/, "").replace(/^Numpad/, "num");
          if (!/^([A-Z0-9]|num\d|F\d{1,2}|Space)$/.test(k)) return;
          change(
            [
              e.ctrlKey && "Ctrl",
              e.altKey && "Alt",
              e.shiftKey && "Shift",
              e.metaKey && "Super",
              k,
            ]
              .filter(Boolean)
              .join("+"),
          );
          L(false);
        }}
      >
        <Keyboard />
        {listen ? "Press keys…" : value || "Assign"}
      </button>
      {value && <Btn icon={X} title="Clear" fn={() => change("")} />}
    </div>
  );
}

async function task(fn) {
  if (busy) return;
  busy = true;
  cancel = false;
  status = "Preparing…";
  redraw();
  try {
    await fn();
  } catch (e) {
    note(cancel ? "Cancelled" : e);
  } finally {
    busy = false;
    status = "";
    redraw();
  }
}
function make(meta, b, dest) {
  return {
    id: uid(),
    original: meta.hash,
    hash: meta.hash,
    name: meta.name || "Recording",
    board: dest,
    color: colors[sounds.length % 6],
    icon: sounds.length % 8,
    keys: {},
    duration: b.duration,
    wave: peaks(b),
    vol: 1,
  };
}
async function batch(list, dest) {
  if (!list.length) return note("No supported files selected.");
  await task(async () => {
    let added = 0,
      skip = 0,
      errors = [];
    for (let [i, f] of list.entries()) {
      if (cancel) break;
      try {
        status = "Importing " + (i + 1) + " / " + list.length + " · " + f.name;
        redraw();
        let meta = await call("convert", f);
        if (cancel) break;
        if (sounds.some((s) => s.original === meta.hash)) {
          skip++;
          continue;
        }
        let s = make({ ...meta, name: f.name }, await decode(meta.hash), dest);
        sounds.unshift(s);
        added++;
        persist();
      } catch (e) {
        if (!cancel) errors.push(f.name);
      }
    }
    note(
      (cancel ? "Cancelled · " : "") +
        added +
        " added · " +
        skip +
        " duplicates" +
        (errors.length ? " · Failed: " + errors.join(", ") : ""),
    );
    if (added) {
      board = dest || nav[0];
      query = "";
      modal = "";
    }
  });
}
let destination = "";
function add(t = 0) {
  tab = t;
  destination = boards.some((b) => b.id === board) ? board : "";
  open("Add Sound");
}
function Import() {
  const [url, U] = useState(""),
    [phase, P] = useState("idle");
  const platform = /youtu\.be|youtube\.com/i.test(url)
    ? "YouTube"
    : /tiktok/i.test(url)
      ? "TikTok"
      : /instagram/i.test(url)
        ? "Instagram"
        : /soundcloud/i.test(url)
          ? "SoundCloud"
          : "Public media";
  const Platform =
    { YouTube: Film, Instagram: Camera, SoundCloud: Cloud, TikTok: Music2 }[
      platform
    ] || Link;
  async function prepare(a) {
    await task(async () => {
      const m = await call("convert", a);
      if (cancel) return;
      const s = make(m, await decode(m.hash), destination);
      if (sounds.some((x) => x.original === s.hash))
        note("Duplicate audio already in library. Save to add another copy.");
      open("Edit sound", {
        ...s,
        fresh: true,
        download: !!a.url,
        creator: m.creator,
        cover: m.thumb,
        sourceDuration: m.duration,
      });
    });
  }
  async function record() {
    P("requesting");
    await ctx.resume();
    let source;
    try {
      source = await getMic();
    } catch (e) {
      P("idle");
      throw e;
    }
    if (modal !== "Add Sound" || tab !== 2) {
      source.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = source;
    refresh();
    recordNode = ctx.createMediaStreamSource(stream);
    recordMeter = ctx.createAnalyser();
    recordNode.connect(recordMeter);
    let chunks = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      source.getTracks().forEach((t) => t.stop());
      if (stream !== source) return;
      recorded = new Uint8Array(await new Blob(chunks).arrayBuffer());
      P("ready");
    };
    rec.start();
    P("recording");
  }
  return (
    <>
      <div className="tabs">
        {["From link", "Local files", "Record audio"].map((n, i) => (
          <Btn
            key={n}
            icon={[Link, Folder, Mic][i]}
            active={tab === i}
            fn={() => {
              if (
                !busy &&
                !["recording", "paused", "requesting"].includes(phase)
              ) {
                tab = i;
                redraw();
              }
            }}
          >
            {n}
          </Btn>
        ))}
      </div>
      <label>
        Soundboard
        {boardSelect(destination, (v) => {
          destination = v;
          redraw();
        })}
      </label>
      {tab === 0 ? (
        <>
          <div className="field">
            <Platform />
            {platform}
          </div>
          <input
            autoFocus
            placeholder="Paste a public media URL"
            value={url}
            onChange={(e) => U(e.target.value)}
          />
          <p>
            YouTube, Shorts, TikTok, Reels, SoundCloud and direct audio. Only
            import media you have permission to download. The public clip
            downloads locally for trimming and preview.
          </p>
          <button
            className="primary"
            onClick={() => prepare({ url })}
            disabled={busy || !/^https?:\/\//i.test(url)}
          >
            Fetch & preview
          </button>
        </>
      ) : tab === 1 ? (
        <div className="drop">
          <Upload />
          <h3>Drop audio, videos or folders here</h3>
          <p>MP3 · WAV · OGG · FLAC · M4A · AAC · OPUS · MP4 · WEBM · MOV</p>
          <div className="row center">
            {["Choose files", "Choose folder"].map((n, i) => (
              <Btn
                key={n}
                cls={i ? "" : "primary"}
                fn={async () => batch(await call("pick", !!i), destination)}
              >
                {n}
              </Btn>
            ))}
          </div>
        </div>
      ) : (
        <>
          {phase === "requesting" && <p>Waiting for microphone access…</p>}
          {phase === "idle" && (
            <>
              <label>Microphone{device("input")}</label>
              <Btn icon={Mic} cls="primary" fn={record}>
                Start recording
              </Btn>
            </>
          )}
          {["recording", "paused"].includes(phase) && (
            <>
              <Wave an={recordMeter} height={100} />
              <Meter node={recordMeter} />
              <div className="row">
                <Btn
                  icon={phase === "paused" ? Play : Pause}
                  fn={() => {
                    phase === "paused" ? rec.resume() : rec.pause();
                    P(rec.state);
                  }}
                >
                  {phase === "paused" ? "Resume" : "Pause"}
                </Btn>
                <Btn icon={Square} fn={() => rec.stop()}>
                  Stop recording
                </Btn>
              </div>
            </>
          )}
          {phase === "ready" && (
            <Btn icon={Scissors} fn={() => prepare({ bytes: recorded })}>
              Preview & trim
            </Btn>
          )}
        </>
      )}
    </>
  );
}
function Art({ s }) {
  let Icon = icons[s.icon] || AudioLines;
  return (
    <span
      className="art"
      style={{ color: s.color, backgroundColor: s.color + "20" }}
    >
      {s.thumb ? <img src={s.thumb} /> : <Icon />}
    </span>
  );
}
function Customize({ s, update }) {
  return (
    <>
      <div className="row wrap">
        {icons.map((I, i) => (
          <Btn
            key={i}
            icon={I}
            active={s.icon === i}
            fn={() => update({ icon: i, thumb: "" })}
          />
        ))}
      </div>
      <div className="row">
        {colors.map((c) => (
          <button
            key={c}
            className="swatch"
            style={{ background: c }}
            onClick={() => update({ color: c })}
          >
            {c === s.color && <Check />}
          </button>
        ))}
        <input
          type="color"
          value={s.color || colors[0]}
          onChange={(e) => update({ color: e.target.value })}
        />
      </div>
    </>
  );
}
function Editor({ s }) {
  const [draft, D] = useState({ ...s }),
    [buffer, B] = useState<AudioBuffer>(null),
    [zoom, Z] = useState(1),
    [past, H] = useState([]),
    [future, F] = useState([]),
    [fx, E] = useState<any>(null),
    [cursor, C] = useState(0),
    [format, T] = useState("mp3");
  const update = (a) => D({ ...draft, ...a }),
    preview = voices.find((v) => v.preview),
    dragging = useRef("");
  useEffect(() => {
    decode(s.original).then((b) => {
      B(b);
      E(s.fx || base(b));
    });
  }, []);
  function base(b) {
    return {
      start: 0,
      end: b.duration,
      fadeIn: 0,
      fadeOut: 0,
      pitch: 0,
      speed: 1,
      volume: 1,
      reverse: false,
    };
  }
  if (!buffer || !fx) return <p>Decoding original…</p>;
  const duration = buffer.duration;
  function change(a, remember = true) {
    if (remember) H([...past.slice(-100), fx]);
    F([]);
    E({ ...fx, ...a });
  }
  function trim(start, end, remember = true) {
    start = Math.max(0, Math.min(start, duration - 0.001));
    end = Math.min(duration, Math.max(start + 0.001, end));
    change({ start, end }, remember);
  }
  function analyze(normalize) {
    let first = buffer.length,
      last = 0,
      max = 0;
    for (let i = 0; i < buffer.numberOfChannels; i++) {
      let ch = buffer.getChannelData(i);
      for (
        let k = Math.floor(fx.start * buffer.sampleRate);
        k < fx.end * buffer.sampleRate && k < ch.length;
        k++
      ) {
        let v = Math.abs(ch[k]);
        if (v > 0.008) {
          first = Math.min(first, k);
          last = Math.max(last, k);
        }
        max = Math.max(max, v);
      }
    }
    if (normalize) change({ volume: max ? 0.98 / max : 1 });
    else if (last > first)
      trim(first / buffer.sampleRate, (last + 1) / buffer.sampleRate);
    else note("No signal above silence threshold");
  }
  function render(action) {
    task(async () => {
      const result = await call("convert", {
        edit: s.original,
        fx,
        export: action === "export" ? format : undefined,
      });
      if (cancel) return;
      if (action === "export") {
        if (result) note("Exported");
        return;
      }
      let b = await decode(result.hash);
      let item = {
        ...draft,
        fx,
        hash: result.hash,
        wave: peaks(b),
        duration: b.duration,
        fresh: false,
        cover: undefined,
      };
      if (action === "preview") return play({ ...item, id: "preview" }, true);
      lastBuffer = null;
      peakData = null;
      if (!draft.name.trim()) throw Error("Enter a name");
      stopSound(s);
      voices.filter((v) => v.preview).forEach(remove);
      if (s.fresh || action === "new") {
        if (!s.fresh) {
          item.id = uid();
          item.keys = {};
          item.count = 0;
          item.recent = 0;
        }
        sounds.unshift(item);
      } else Object.assign(s, item);
      board = item.board || nav[0];
      query = "";
      modal = "";
      persist();
    });
  }
  function point(e) {
    let r = e.currentTarget.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(duration, ((e.clientX - r.left) / r.width) * duration),
    );
  }

  return (
    <>
      <div className="row">
        {s.cover ? (
          <img className="cover" src={s.cover} referrerPolicy="no-referrer" />
        ) : (
          <Art s={draft} />
        )}
        <input
          value={draft.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        {boardSelect(draft.board, (board) => update({ board }))}
      </div>
      {s.download && (
        <small>
          {s.creator || "Public media"} · {time(s.sourceDuration || duration)}
        </small>
      )}
      <div className="row">
        <Btn
          icon={Undo2}
          title="Undo"
          fn={() => {
            if (past.length) {
              F([fx, ...future]);
              E(past.at(-1));
              H(past.slice(0, -1));
            }
          }}
        />
        <Btn
          icon={Redo2}
          title="Redo"
          fn={() => {
            if (future.length) {
              H([...past, fx]);
              E(future[0]);
              F(future.slice(1));
            }
          }}
        />
        <Btn icon={RotateCcw} fn={() => change(base(buffer))}>
          Original
        </Btn>
        <span className="grow" />
        <small>Cursor {time(cursor, true)}</small>Zoom{range(zoom, Z, 12, 1, 1)}
      </div>
      <div className="scrollwave">
        <div
          style={{ width: zoom * 100 + "%", position: "relative" }}
          onPointerDown={(e) => {
            let t = point(e),
              tol = (duration * 15) / e.currentTarget.clientWidth;
            dragging.current =
              Math.min(Math.abs(t - fx.start), Math.abs(t - fx.end)) < tol
                ? Math.abs(t - fx.start) < Math.abs(t - fx.end)
                  ? "start"
                  : "end"
                : "";
            if (dragging.current) {
              e.currentTarget.setPointerCapture(e.pointerId);
              H([...past, fx]);
            } else {
              C(t);
              play({ ...s, hash: s.original, id: "preview" }, true, t);
            }
          }}
          onPointerMove={(e) => {
            if (dragging.current === "start")
              trim(Math.min(point(e), fx.end - 0.001), fx.end, false);
            if (dragging.current === "end") trim(fx.start, point(e), false);
          }}
          onPointerUp={() => (dragging.current = "")}
        >
          <Wave
            data={editorPeaks(buffer, zoom)}
            height={116}
            markers={[fx.start / duration, fx.end / duration]}
            v={preview?.s.hash === s.original ? preview : null}
          />
          <i style={{ left: (100 * cursor) / duration + "%" }} />
        </div>
      </div>
      <div className="row">
        In{" "}
        <input
          type="number"
          step=".001"
          value={+fx.start.toFixed(3)}
          onChange={(e) =>
            trim(Math.min(+e.target.value, fx.end - 0.001), fx.end)
          }
        />{" "}
        Out{" "}
        <input
          type="number"
          step=".001"
          value={+fx.end.toFixed(3)}
          onChange={(e) => trim(fx.start, +e.target.value)}
        />
        <small>{time(fx.end - fx.start, true)}</small>
        <Btn
          icon={preview ? Square : Play}
          fn={() => (preview ? remove(preview) : render("preview"))}
        >
          {preview ? "Stop" : "Preview edits"}
        </Btn>
      </div>
      <div className="columns">
        {[
          ["fadeIn", "Fade in · s", 0, 10],
          ["fadeOut", "Fade out · s", 0, 10],
          ["speed", "Speed", 0.5, 2],
          ["pitch", "Pitch · st", -12, 12],
          ["volume", "Gain ×", 0, 3],
        ].map(([k, label, min, max]: any) => (
          <label key={k}>
            {label} {+fx[k].toFixed(2)}
            {range(
              fx[k],
              (v) => change({ [k]: v }),
              max,
              min,
              k === "pitch" ? 1 : 0.01,
            )}
          </label>
        ))}
        <label>
          Shortcut
          <Key
            value={draft.keys[o.profile]}
            change={(k) => update({ keys: { ...draft.keys, [o.profile]: k } })}
          />
        </label>
      </div>
      <div className="row wrap">
        <Btn active={fx.reverse} fn={() => change({ reverse: !fx.reverse })}>
          Reverse
        </Btn>
        <Btn fn={() => analyze(true)}>Normalize</Btn>
        <Btn fn={() => analyze(false)}>Trim silence</Btn>
        <span className="grow" />
        {select(format, ["mp3", "wav", "ogg"], T)}
        <Btn icon={Download} fn={() => render("export")}>
          Export
        </Btn>
      </div>
      <div className="row end">
        {!s.fresh && <Btn fn={() => render("new")}>Save as new</Btn>}
        <Btn cls="primary" icon={Check} fn={() => render("save")}>
          {s.fresh ? "Add to library" : "Save changes"}
        </Btn>
      </div>
    </>
  );
}
let lastBuffer, peakData, level;
function editorPeaks(b, z) {
  if (lastBuffer !== b || level !== z) {
    lastBuffer = b;
    level = z;
    peakData = peaks(b, 700 * z);
  }
  return peakData;
}

function device(k) {
  const ds = devices.filter(
    (d) =>
      d.kind === (k === "input" ? "audioinput" : "audiooutput") &&
      d.deviceId &&
      !["default", "communications"].includes(d.deviceId),
  );
  return select(
    o[k],
    [
      ["", k === "secondary" ? "Disabled" : "Windows default"],
      ...ds.map((d, i) => [d.deviceId, d.label || "Device " + (i + 1)]),
    ],
    (v) => set(k, v),
  );
}
function toggle(k, label) {
  return (
    <label>
      {label}
      <input
        type="checkbox"
        checked={!!o[k]}
        onChange={(e) => set(k, e.target.checked)}
      />
    </label>
  );
}
async function archive(a: any) {
  let data = await call("archive", a);
  if (!data) return;
  if (a.restore) {
    const ids = new Map();
    for (let b of data.boards) {
      let id = uid();
      ids.set(b.id, id);
      boards.push({ ...b, id });
    }
    for (let s of data.sounds)
      sounds.push({
        ...s,
        board: ids.get(s.board) || "",
        id: uid(),
        keys: s.keys || {},
        thumb: s.thumb?.startsWith("data:image/") ? s.thumb : "",
        cover: "",
      });
    if (data.opt)
      o = {
        ...defaults,
        ...data.opt,
        secondary: "",
        input: "",
        output: "",
        disabled: true,
      };
    micOff();
    route();
    persist();
    note("Merged library. Review devices and shortcuts.");
  } else note("Pack saved");
}
function testSound() {
  ctx.resume();
  let osc = ctx.createOscillator(),
    g = ctx.createGain();
  osc.frequency.value = 440;
  g.gain.value = 0.09;
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
  osc.connect(g).connect(master);
  osc.start();
  osc.stop(ctx.currentTime + 0.61);
}
function Settings() {
  const [size, S] = useState(0),
    [profile, P] = useState(""),
    [wizard, W] = useState(0);
  useEffect(() => {
    call("size").then(S);
    refresh();
  }, []);
  const cables = devices.filter(
    (d) => d.kind === "audiooutput" && /cable|voicemeeter/i.test(d.label),
  );
  return (
    <>
      <div className="tabs">
        {["General", "Audio", "Appearance", "Hotkeys", "Storage"].map((k) => (
          <Btn
            key={k}
            active={settings === k}
            fn={() => {
              settings = k;
              redraw();
            }}
          >
            {k}
          </Btn>
        ))}
      </div>
      {settings === "General" ? (
        <>
          <label>
            Launch at Windows startup
            <input
              type="checkbox"
              checked={startup}
              onChange={async (e) => {
                let b = e.target.checked;
                await call("startup", b);
                startup = b;
                redraw();
              }}
            />
          </label>
          {toggle("tray", "Minimize to tray")}
          {toggle("top", "Always on top")}
          <label>
            Default import folder
            <Btn
              icon={Folder}
              fn={async () => {
                let path = await call("from");
                if (path) set("from", path);
              }}
            >
              Browse
            </Btn>
          </label>
          <small>{o.from || "Last used folder"}</small>
        </>
      ) : settings === "Audio" ? (
        <>
          <div className="row">
            <Btn
              icon={Headphones}
              active={!!wizard}
              fn={() => W(wizard ? 0 : 1)}
            >
              Discord setup
            </Btn>
            <Btn icon={RefreshCw} fn={refresh}>
              Refresh devices
            </Btn>
            <Btn icon={Play} fn={testSound}>
              Test sound
            </Btn>
          </div>
          {wizard > 0 && (
            <div className="hint">
              <b>Step {wizard} of 3</b>
              <p>
                {wizard === 1
                  ? cables.length
                    ? "Detected " + cables.map((d) => d.label).join(", ")
                    : "No named cable detected. If labels are hidden, explicitly start microphone recording then stop it to grant audio access. A virtual cable must be installed separately."
                  : wizard === 2
                    ? "Choose headphones for local output and CABLE Input as secondary. Select a physical mic and enable passthrough if you want your voice included."
                    : "Set Discord → Voice & Video → Input Device to CABLE Output. Keep Discord output on headphones. Use Test sound and check the input meter in Discord."}
              </p>
              <Btn fn={() => W((wizard + 1) % 4)}>
                {wizard === 3 ? "Done" : "Next"}
              </Btn>
            </div>
          )}
          <label>Headphones / local{device("output")}</label>
          {toggle("local", "Monitor locally")}
          <label>
            Monitor level{range(o.monitor, (v) => set("monitor", v))}
          </label>
          <label>Secondary output{device("secondary")}</label>
          <label>Send level{range(o.send, (v) => set("send", v))}</label>
          <label>Microphone{device("input")}</label>
          <div className="row">
            <Btn icon={Mic} active={!!micStream} fn={microphone}>
              {micStream ? "End passthrough" : "Start passthrough"}
            </Btn>
            <Btn
              icon={MicOff}
              active={micMuted}
              fn={() => {
                micMuted = !micMuted;
                gains();
                redraw();
              }}
            >
              Mute mic
            </Btn>
            <Meter node={micMeter} />
          </div>
          <label>
            Playback mode{select(o.mode, modes, (v) => set("mode", v))}
          </label>
          <label>
            Maximum voices
            {select(o.limit, [1, 2, 4, 8, 12, 16, 24, 32], (v) =>
              set("limit", +v),
            )}
          </label>
          <label>
            Buffer hint · after restart
            {select(o.buffer, ["interactive", "balanced", "playback"], (v) =>
              set("buffer", v),
            )}
          </label>
        </>
      ) : settings === "Appearance" ? (
        <>
          <label>
            Theme
            {select(o.theme, ["Dark", "Light", "OLED"], (v) => set("theme", v))}
          </label>
          <label>
            Accent
            <input
              type="color"
              value={o.accent}
              onChange={(e) => set("accent", e.target.value)}
            />
          </label>
          <label>
            Pad width · {o.size}px
            {range(o.size, (v) => set("size", v), 310, 170, 10)}
          </label>
          <label>
            Motion{range(o.motion, (v) => set("motion", v), 1.4, 0, 0.1)}
          </label>
          {toggle("reduced", "Reduced motion")}
        </>
      ) : settings === "Hotkeys" ? (
        <>
          {toggle("disabled", "Disable global shortcuts")}
          <div className="row">
            {select(o.profile, o.profiles, (v) => set("profile", v))}
            <input
              placeholder="New profile"
              value={profile}
              onChange={(e) => P(e.target.value)}
            />
            <Btn
              icon={Plus}
              title="Add profile"
              fn={() => {
                if (profile.trim() && !o.profiles.includes(profile)) {
                  o.profiles.push(profile);
                  set("profile", profile);
                  P("");
                }
              }}
            />
          </div>
          {conflicts.length > 0 && (
            <p className="danger">
              Conflicts or unavailable keys · {conflicts.join(", ")}
            </p>
          )}
          <label>
            Stop all
            <Key value={o.stop} change={(k) => set("stop", k)} />
          </label>
          <label>
            Mute board
            <Key value={o.muteKey} change={(k) => set("muteKey", k)} />
          </label>
          {sounds
            .filter((s) => !s.trash)
            .map((s) => (
              <label key={s.id}>
                {s.name}
                <Key
                  value={s.keys[o.profile]}
                  change={(k) => {
                    s.keys[o.profile] = k;
                    persist();
                  }}
                />
              </label>
            ))}
          <Btn
            fn={() => {
              for (let s of sounds) delete s.keys[o.profile];
              o.stop = defaults.stop;
              set("muteKey", defaults.muteKey);
            }}
          >
            Reset this profile
          </Btn>
        </>
      ) : (
        <>
          <small>{locationPath}</small>
          <h3>{(size / 1048576).toFixed(1)} MB of managed audio</h3>
          <Btn
            icon={Trash2}
            fn={async () => {
              await call("clean");
              cache.clear();
              lastBuffer = null;
              S(await call("size"));
              note("Unused audio and browser cache cleared");
            }}
          >
            Clean unused renders & cache
          </Btn>
          <Btn icon={Download} fn={() => archive({})}>
            Back up library
          </Btn>
          <Btn icon={Upload} fn={() => archive({ restore: true })}>
            Merge backup or soundboard pack
          </Btn>
          <p>
            Restoring appends sounds and boards. A full backup also restores
            preferences with device assignments cleared and shortcuts disabled
            for review.
          </p>
        </>
      )}
    </>
  );
}
function Properties({ s, isBoard = false }: any) {
  const many = Array.isArray(s),
    items = many ? s : [s];
  const [d, D] = useState<any>(many ? {} : { ...s }),
    update = (a) => D({ ...d, ...a });
  function save() {
    if (!many && !d.name?.trim()) return note("Enter a name");
    if (isBoard) {
      if (!s.id) boards.push({ ...d, id: uid() });
      else Object.assign(s, d);
    } else
      for (let x of items) {
        Object.assign(x, d);
        for (let v of voices) if (v.s.id === x.id) v.g.gain.value = x.vol;
      }
    selected = [];
    persist();
    close();
  }
  return (
    <>
      {!many && (
        <input
          autoFocus
          value={d.name}
          placeholder="Name"
          onChange={(e) => update({ name: e.target.value })}
        />
      )}
      {!isBoard && (
        <>
          <label>
            Soundboard{boardSelect(d.board, (v) => update({ board: v }))}
          </label>
          <label>
            Tags
            <input
              placeholder="gaming, reactions"
              value={d.tags || ""}
              onChange={(e) => update({ tags: e.target.value })}
            />
          </label>
          <label>
            Playback
            {select(d.mode, [["", "Use default"], ...modes], (mode) =>
              update({ mode }),
            )}
          </label>
          <label>
            Volume · {Math.round((d.vol ?? 1) * 100)}%
            {range(d.vol ?? 1, (vol) => update({ vol }), 2)}
          </label>
          {!many && (
            <label>
              Shortcut
              <Key
                value={d.keys[o.profile]}
                change={(k) => update({ keys: { ...d.keys, [o.profile]: k } })}
              />
            </label>
          )}
          <label>
            Thumbnail
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                let f = e.target.files[0];
                if (!f) return;
                let img = await createImageBitmap(f),
                  c = document.createElement("canvas");
                c.width = c.height = 128;
                c.getContext("2d").drawImage(img, 0, 0, 128, 128);
                update({ thumb: c.toDataURL("image/webp") });
              }}
            />
          </label>
        </>
      )}
      <Customize s={d} update={update} />
      <div className="row end">
        {isBoard && s.id && (
          <>
            <Btn icon={Download} fn={() => archive({ board: s.id })}>
              Export pack
            </Btn>
            <Btn
              cls="danger"
              fn={() => {
                boards = boards.filter((x) => x !== s);
                sounds
                  .filter((x) => x.board === s.id)
                  .forEach((x) => (x.board = ""));
                go(nav[0]);
                persist();
              }}
            >
              Remove board only
            </Btn>
          </>
        )}
        <Btn cls="primary" fn={save}>
          Save
        </Btn>
      </div>
    </>
  );
}
function trash(items) {
  for (let x of items) {
    if (last === x) last = null;
    stopSound(x);
    x.trash = !x.trash;
  }
  selected = [];
  persist();
  close();
}
function Menu({ s }) {
  return (
    <>
      <div className="row">
        <Art s={s} />
        <h3>{s.name}</h3>
      </div>
      {voices
        .filter((v) => v.s === s)
        .map((v, i) => (
          <div key={i} className="row">
            Voice {i + 1}
            <Btn icon={v.paused ? Play : Pause} fn={() => pause(v)} />
            <Btn icon={Square} fn={() => remove(v)} />
          </div>
        ))}
      {!s.trash && (
        <>
          <Btn icon={SlidersHorizontal} fn={() => open("Sound properties", s)}>
            Properties & shortcut
          </Btn>
          <Btn icon={Scissors} fn={() => open("Edit sound", s)}>
            Edit audio
          </Btn>
          <Btn
            icon={Copy}
            fn={() => {
              sounds.unshift({
                ...s,
                id: uid(),
                keys: {},
                name: s.name + " copy",
                recent: 0,
                count: 0,
              });
              persist();
              close();
            }}
          >
            Duplicate
          </Btn>
          <Btn
            icon={Check}
            fn={() => {
              toggleSelection(s);
              close();
            }}
          >
            Toggle selection
          </Btn>
        </>
      )}
      <Btn icon={s.trash ? RotateCcw : Trash2} fn={() => trash([s])}>
        {s.trash ? "Restore" : "Move to trash"}
      </Btn>
    </>
  );
}
function toggleSelection(s) {
  selected = selected.includes(s.id)
    ? selected.filter((x) => x !== s.id)
    : [...selected, s.id];
  redraw();
}
function Palette() {
  let [q, Q] = useState("");
  let results = [
    ["Add sound", () => add()],
    ["Settings", () => open("Settings")],
    [
      "Stop all",
      () => {
        stopAll();
        close();
      },
    ],
    ...nav.map((n) => [n, () => go(n)]),
    ...boards.map((b) => [b.name, () => go(b.id)]),
    ...sounds
      .filter((s) => !s.trash)
      .map((s) => [
        s.name,
        () => {
          play(s);
          close();
        },
      ]),
  ]
    .filter(([n]) => n.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 60);
  return (
    <>
      <input
        autoFocus
        placeholder="Sounds, boards and commands"
        value={q}
        onChange={(e) => Q(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") results[0]?.[1]();
        }}
      />
      {results.map(([name, fn], i) => (
        <Btn key={i} fn={fn}>
          {name}
        </Btn>
      ))}
    </>
  );
}

function Pad({ s }) {
  let v = voices.filter((x) => x.s.id === s.id).at(-1),
    hold = (s.mode || o.mode) === "Hold",
    chosen = selected.includes(s.id);
  const key = s.keys[o.profile];
  function fire(e) {
    if (e.ctrlKey || e.shiftKey || selected.length) return toggleSelection(s);
    if (s.trash) return open("Sound menu", s);
    if (!hold || e.detail === 0) play(s);
  }
  return (
    <article
      role="button"
      tabIndex={0}
      draggable={!hold}
      onDragStart={(e) => {
        drag = s.id;
        e.dataTransfer.setData("text/plain", s.id);
      }}
      onDragEnd={() => (drag = "")}
      onContextMenu={(e) => {
        e.preventDefault();
        open("Sound menu", s);
      }}
      onPointerDown={(e) => {
        if (
          hold &&
          !s.trash &&
          !selected.length &&
          !e.ctrlKey &&
          e.button === 0 &&
          !(e.target as Element).closest("button")
        ) {
          e.currentTarget.setPointerCapture(e.pointerId);
          play(s);
        }
      }}
      onLostPointerCapture={() => {
        if (hold) stopSound(s);
      }}
      onKeyDown={(e) => {
        if (
          e.currentTarget === e.target &&
          ["Enter", " "].includes(e.key) &&
          !e.repeat
        ) {
          e.preventDefault();
          fire(e);
        }
      }}
      onKeyUp={() => {
        if (hold) stopSound(s);
      }}
      onClick={fire}
      style={{ "--pad": s.color } as any}
      className={(v ? "playing " : "") + (chosen ? "chosen" : "")}
    >
      <div className="row">
        <Art s={s} />
        <span className="grow" />
        {chosen && <Check />}
        {v && (
          <Btn
            icon={v.paused ? Play : Pause}
            title="Pause or resume"
            fn={() => pause(v)}
          />
        )}
        {v && <Btn icon={Square} title="Stop sound" fn={() => stopSound(s)} />}
        {!v && !s.trash && (
          <Btn
            cls="hover"
            title="Edit sound"
            icon={Scissors}
            fn={() => open("Edit sound", s)}
          />
        )}
        <Btn
          icon={Heart}
          title="Favorite"
          cls={s.fav ? "fav" : ""}
          fn={() => {
            s.fav = !s.fav;
            persist();
          }}
        />
        <Btn
          icon={Ellipsis}
          title="Sound menu"
          fn={() => open("Sound menu", s)}
        />
      </div>
      <strong title={s.name}>{s.name}</strong>
      {!mini && <Wave data={s.wave} v={v} color={s.color} height={34} />}
      <div className="row meta">
        <span>
          {s.duration < 1 ? s.duration.toFixed(2) + "s" : time(s.duration)}
        </span>
        <span className="grow" />
        {key ? <kbd>{key}</kbd> : <Play />}
      </div>
    </article>
  );
}
function Clock({ v, s }) {
  let [, R] = useState(0);
  useEffect(() => {
    if (v) {
      let f = setInterval(() => R(Date.now()), 150);
      return () => clearInterval(f);
    }
  }, [v]);
  return (
    <small>
      {time(position(v))} / {time(s?.duration)}
    </small>
  );
}
function audioSettings() {
  settings = "Audio";
  open("Settings");
}
function Footer() {
  let v = live(),
    s = v?.s || last;
  return (
    <footer>
      <div className="now row">
        {s ? <Art s={s} /> : <AudioLines />}
        <div>
          <strong>{s?.name || "Ready to play"}</strong>
          <small>
            {voices.length ? voices.length + " active" : "No active sounds"}
          </small>
        </div>
      </div>
      <Btn
        icon={v && !v.paused ? Pause : Play}
        cls="round"
        title="Play / pause"
        fn={() => (v ? pause(v) : s ? play(s) : note("Select a sound first"))}
      />
      <Btn icon={Square} title="Stop current" fn={() => v && remove(v)} />
      <Btn
        icon={Repeat}
        active={v ? v.loop : loop}
        title="Loop"
        fn={() => {
          loop = !(v ? v.loop : loop);
          if (v) {
            v.loop = loop;
            if (v.src) v.src.loop = loop;
          }
          redraw();
        }}
      />
      <div className="timeline">
        {s ? (
          <Wave
            data={s.wave}
            color={s.color}
            v={v}
            height={32}
            seek={(r) =>
              v ? start(v, r * v.b.duration) : play(s, false, r * s.duration)
            }
          />
        ) : (
          <div className="line" />
        )}
      </div>
      <Clock v={v} s={s} />
      <Btn cls="stop" icon={Square} title="Stop all" fn={stopAll}>
        Stop all
      </Btn>
      <Btn
        icon={muted ? VolumeX : Volume2}
        title="Mute soundboard"
        active={muted}
        fn={() => {
          muted = !muted;
          gains();
          redraw();
        }}
      />
      {range(o.master, (v) => set("master", v))}
      <Meter node={outMeter} />
      <Btn
        icon={micStream ? Mic : Headphones}
        active={!!micStream}
        title="Audio devices & routing"
        fn={audioSettings}
      />
    </footer>
  );
}
function visible() {
  let q = query.toLowerCase().trim();
  return sounds
    .filter(
      (s) =>
        (board === nav[4]
          ? s.trash
          : !s.trash &&
            (board === nav[0] ||
              (board === nav[1] && s.fav) ||
              (board === nav[2] && s.recent) ||
              (board === nav[3] && s.download) ||
              s.board === board)) &&
        (!q || (s.name + " " + (s.tags || "")).toLowerCase().includes(q)),
    )
    .sort((a, b) =>
      board === nav[2]
        ? b.recent - a.recent
        : o.sort === "Most played"
          ? (b.count || 0) - (a.count || 0)
          : o.sort === "Name"
            ? a.name.localeCompare(b.name)
            : o.sort === "Duration"
              ? a.duration - b.duration
              : 0,
    );
}
function Library({ list }) {
  const [page, P] = useState(0),
    size = 96,
    max = Math.ceil(list.length / size),
    current = Math.min(page, max - 1);
  return (
    <>
      {max > 1 && (
        <div className="row selection">
          <Btn fn={() => P(Math.max(0, current - 1))}>Previous</Btn>
          <small>
            Page {current + 1} / {max}
          </small>
          <Btn fn={() => P(Math.min(max - 1, current + 1))}>Next</Btn>
        </div>
      )}
      <div key={current} className={o.list && !mini ? "pads rows" : "pads"}>
        {list.slice(current * size, current * size + size).map((s) => (
          <Pad key={s.id} s={s} />
        ))}
      </div>
    </>
  );
}
function App() {
  let [, R] = useState(0);
  redraw = () => R((x) => x + 1);
  let list = visible(),
    name = boards.find((b) => b.id === board)?.name || board;
  function move(i, d) {
    let j = i + d;
    if (j < 0 || j >= boards.length) return;
    boards.splice(j, 0, ...boards.splice(i, 1));
    persist();
  }
  function drop(b) {
    let group = selected.includes(drag) ? selected : [drag];
    sounds.forEach((s) => {
      if (group.includes(s.id)) s.board = b.id;
    });
    drag = "";
    selected = [];
    note("Moved to " + b.name);
    persist();
  }
  const items = sounds.filter((s) => selected.includes(s.id));
  return (
    <div
      className={"shell " + o.theme + (mini ? " mini" : "")}
      style={
        {
          "--accent": o.accent,
          "--size": o.size + "px",
          "--speed": (o.reduced ? 0 : 160 * o.motion) + "ms",
        } as any
      }
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length && (!modal || modal === "Add Sound")) {
          let dest = modal
            ? destination
            : boards.some((b) => b.id === board)
              ? board
              : "";
          tab = 1;
          open("Add Sound");
          batch(await api.drop(Array.from(e.dataTransfer.files)), dest);
        }
      }}
    >
      <header>
        <div className="brand">
          <img src="logo.png" />
          ECHO
        </div>
        <span className="grow" />
        {micStream && (
          <Btn icon={Mic} active title="End microphone passthrough" fn={micOff}>
            Mic live
          </Btn>
        )}
        <Btn
          icon={PanelsTopLeft}
          title="Toggle mini board"
          fn={async () => {
            mini = await call("window", "mini");
            redraw();
          }}
        />
        <Btn icon={Minus} title="Minimize" fn={() => call("window", "min")} />
        <Btn
          icon={Maximize2}
          title="Maximize"
          fn={() => call("window", "max")}
        />
        <Btn icon={X} title="Close" fn={() => call("window", "close")} />
      </header>
      {!mini && (
        <aside>
          {nav.map((n, i) => (
            <Btn
              key={n}
              icon={navIcons[i]}
              active={board === n}
              fn={() => go(n)}
            >
              {n}
            </Btn>
          ))}
          <div className="heading">
            Soundboards
            <span className="grow" />
            <Btn
              icon={Plus}
              title="New soundboard"
              fn={() =>
                open("Soundboard", { name: "", icon: 2, color: colors[1] })
              }
            />
          </div>
          <div className="boards">
            {boards.map((b, i) => (
              <div
                className={"board row " + (board === b.id ? "active" : "")}
                key={b.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => drag && drop(b)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  open("Soundboard", b);
                }}
              >
                <button className="grow" onClick={() => go(b.id)}>
                  <Art s={b} />
                  <strong>{b.name}</strong>
                </button>
                <div className="tools">
                  {i > 0 && (
                    <Btn
                      icon={ArrowUp}
                      title="Move up"
                      fn={() => move(i, -1)}
                    />
                  )}
                  {i < boards.length - 1 && (
                    <Btn
                      icon={ArrowDown}
                      title="Move down"
                      fn={() => move(i, 1)}
                    />
                  )}
                  <Btn
                    icon={Ellipsis}
                    title="Board settings"
                    fn={() => open("Soundboard", b)}
                  />
                </div>
              </div>
            ))}
            {!boards.length && (
              <button
                className="new"
                onClick={() =>
                  open("Soundboard", { name: "", icon: 2, color: colors[1] })
                }
              >
                <FolderPlus />
                Create board
              </button>
            )}
          </div>
          <Btn icon={Command} fn={() => open("Quick actions")}>
            Commands <kbd>Ctrl K</kbd>
          </Btn>
          <Btn
            icon={Settings2}
            fn={() => {
              settings = "General";
              open("Settings");
            }}
          >
            Settings
          </Btn>
        </aside>
      )}
      <main>
        <div className="toolbar row">
          {mini ? (
            select(board, [...nav, ...boards.map((b) => [b.id, b.name])], go)
          ) : (
            <>
              <h2>{name}</h2>
              <span className="count">{list.length}</span>
            </>
          )}
          <span className="grow" />
          {!mini && (
            <>
              <div className="search">
                <Search />
                <input
                  placeholder="Search sounds"
                  value={query}
                  onChange={(e) => {
                    query = e.target.value;
                    redraw();
                  }}
                />
              </div>
              {select(
                o.sort,
                ["Newest", "Name", "Most played", "Duration"],
                (v) => set("sort", v),
              )}
              <Btn
                icon={o.list ? LayoutGrid : List}
                title="Toggle layout"
                fn={() => set("list", !o.list)}
              />
            </>
          )}
          <Btn cls="primary" icon={Plus} title="Add Sound" fn={() => add()}>
            {!mini && "Add Sound"}
          </Btn>
        </div>
        {items.length > 0 && (
          <div className="row selection">
            {items.length} selected
            <Btn fn={() => open("Bulk edit", items)}>Edit</Btn>
            <Btn fn={() => trash(items)}>
              {board === nav[4] ? "Restore" : "Trash"}
            </Btn>
            <Btn
              icon={X}
              fn={() => {
                selected = [];
                redraw();
              }}
            />
          </div>
        )}
        {list.length ? (
          <Library key={board + query + o.sort} list={list} />
        ) : (
          <div className="empty">
            <div className="symbol">
              {[10, 18, 30, 46, 22, 38, 62, 32, 52, 24, 36, 18, 10].map(
                (h, i) => (
                  <i
                    key={i}
                    style={{ height: h, animationDelay: i * 0.13 + "s" }}
                  />
                ),
              )}
            </div>
            <h2>
              {query
                ? "No matches"
                : board === nav[0]
                  ? "Add your first sound"
                  : board === nav[1]
                    ? "No favorites yet"
                    : board === nav[2]
                      ? "No recent plays"
                      : board === nav[4]
                        ? "Trash is empty"
                        : "No sounds here yet"}
            </h2>
            {!mini && (
              <p>
                {query
                  ? "Try another name or tag."
                  : board === nav[1]
                    ? "Select the heart on a sound to keep it here."
                    : board === nav[4]
                      ? "Removed sounds appear here for recovery."
                      : "Drop audio or video here, import a link, or record your mic."}
              </p>
            )}
            {!mini && !query && ![nav[4], nav[1]].includes(board) && (
              <div className="row">
                <Btn icon={Folder} fn={() => add(1)}>
                  Browse files
                </Btn>
                <Btn icon={Link} fn={() => add()}>
                  Paste link
                </Btn>
                <Btn icon={Mic} fn={() => add(2)}>
                  Record
                </Btn>
              </div>
            )}
          </div>
        )}
      </main>
      {mini ? (
        <div className="row center">
          <Btn icon={Square} fn={stopAll}>
            Stop all
          </Btn>
          <Btn icon={Headphones} fn={audioSettings} />
        </div>
      ) : (
        <Footer />
      )}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section
            className={
              modal === "Edit sound"
                ? "wide"
                : modal === "Sound menu"
                  ? "narrow"
                  : ""
            }
            key={modal}
          >
            <div className="row">
              <h2>{modal}</h2>
              <span className="grow" />
              <Btn title="Dismiss" icon={X} fn={close} />
            </div>
            {modal === "Add Sound" ? (
              <Import />
            ) : modal === "Edit sound" ? (
              <Editor s={target} />
            ) : modal === "Quick actions" ? (
              <Palette />
            ) : modal === "Settings" ? (
              <Settings />
            ) : modal === "Sound menu" ? (
              <Menu s={target} />
            ) : (
              <Properties s={target} isBoard={modal === "Soundboard"} />
            )}
          </section>
        </div>
      )}
      {busy && (
        <div className="overlay">
          <section className="narrow">
            <b>{status}</b>
            <progress />
            <Btn
              fn={() => {
                cancel = true;
                call("cancel");
              }}
            >
              Cancel
            </Btn>
          </section>
        </div>
      )}
      {message && (
        <div
          className="toast"
          onClick={() => {
            message = "";
            redraw();
          }}
        >
          {message}
        </div>
      )}
    </div>
  );
}
api.on((type, arg) => {
  if (type === "status") {
    if (!status.startsWith("Importing")) status = arg;
    redraw();
    return;
  }
  let s = sounds.find((s) => s.id === arg);
  if (type === "release") {
    if (s) stopSound(s);
    return;
  }
  if (arg === "stop") stopAll();
  else if (arg === "mute") {
    muted = !muted;
    gains();
    redraw();
  } else play(s);
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    selected = [];
    close();
  }
  if (!e.defaultPrevented && e.ctrlKey && e.code === "KeyK" && !modal)
    open("Quick actions");
});
navigator.mediaDevices.ondevicechange = refresh;
async function init() {
  const data = await call("load");
  o = { ...defaults, ...data.state.opt };
  sounds = data.state.sounds || [];
  boards = data.state.boards || [];
  conflicts = data.conflicts;
  locationPath = data.dir;
  startup = data.startup;
  createRoot(document.getElementById("root")).render(<App />);
  persist();
  refresh();
  route();
  for (let s of sounds
    .filter((s) => s.duration < 16 && !s.trash)
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, 10))
    await decode(s.hash);
}
init().catch((e) => {
  if (!document.querySelector("main")) document.body.textContent = String(e);
  else note(e);
});
