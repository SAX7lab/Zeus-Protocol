// ZEUS Protocol — Home Screen / Lock Screen widget for the Scriptable app.
// Setup guide: README.md, "Home Screen widget".
//
// Reads the summary the Zeus app saves after every sync, through the
// read-only `widget` Edge Function, with a device token minted in the app
// (Settings → Home Screen widget). The token is kept in Scriptable's Keychain,
// never in this file. Sizes: medium (ring + next four), small (ring + next
// one), Lock Screen rectangular (next item + %) and circular (%).

const ENDPOINT = "https://npdjguzxylmlaogourac.supabase.co/functions/v1/widget";
const TOKEN_KEY = "zeus.widget.token";
const CACHE = FileManager.local().joinPath(FileManager.local().documentsDirectory(), "zeus-widget-cache.json");

const C = {
  bg: new Color("#060b10"), ink: new Color("#d6e9f2"),
  muted: new Color("#d6e9f2", 0.62), faint: new Color("#d6e9f2", 0.34),
  line: new Color("#5fd8f5", 0.18), frost: new Color("#5fd8f5"),
  moss: new Color("#4fe6b0"), clay: new Color("#ff9a5c"), amber: new Color("#ffc247"), rose: new Color("#ff5f6d"),
};
// Same category colours as the app's .tag rules.
const CAT = { health: C.frost, sport: C.clay, mental: C.moss, planning: C.amber, event: C.frost };
const dot = (it) => it.kind === "supp" ? C.moss : it.kind === "task" ? C.amber : (CAT[it.cat] || C.frost);

const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

async function setupToken() {
  const a = new Alert();
  a.title = "Zeus widget";
  a.message = "Paste the token from Zeus → Settings → Home Screen widget.";
  a.addSecureTextField("Device token", "");
  a.addAction("Save");
  a.addCancelAction("Cancel");
  if ((await a.presentAlert()) === -1) return null;
  const t = a.textFieldValue(0).trim();
  if (t) Keychain.set(TOKEN_KEY, t);
  return t || null;
}

async function load(token) {
  try {
    const r = new Request(ENDPOINT);
    r.headers = { Authorization: "Bearer " + token };
    r.timeoutInterval = 15;
    const res = await r.loadJSON();
    if (!res.ok) return { error: res.error || "Could not load." };
    FileManager.local().writeString(CACHE, JSON.stringify(res));
    return res;
  } catch (e) {
    // Offline: fall back to the last good copy, marked as stale.
    if (FileManager.local().fileExists(CACHE)) {
      return { ...JSON.parse(FileManager.local().readString(CACHE)), stale: true };
    }
    return { error: "Offline, and no saved copy yet." };
  }
}

function today(res) {
  const now = new Date(), k = dayKey(now), t = hhmm(now);
  const day = (res.data?.days || []).find((d) => d.date === k);
  if (!day) return { pct: null, done: 0, total: 0, next: [], label: "Open Zeus to sync" };
  const pct = day.total ? Math.round((day.done / day.total) * 100) : 0;
  const next = day.items.filter((i) => !i.done && i.t >= t);
  const missed = day.items.filter((i) => !i.done && i.t < t).length;
  return { pct, done: day.done, total: day.total, next, missed, label: now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }).toUpperCase() };
}

function ring(pct, size, width) {
  const dc = new DrawContext();
  dc.size = new Size(size, size);
  dc.opaque = false;
  dc.respectScreenScale = true;
  const r = (size - width) / 2, c = size / 2;
  const arc = (from, to, color) => {
    const p = new Path(), pts = [];
    for (let a = from; a <= to + 0.001; a += 0.04) pts.push(new Point(c + r * Math.cos(a), c + r * Math.sin(a)));
    p.addLines(pts);
    dc.addPath(p); dc.setStrokeColor(color); dc.setLineWidth(width); dc.strokePath();
  };
  arc(0, Math.PI * 2, C.line);
  if (pct > 0) arc(-Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * pct) / 100, C.frost);
  return dc.getImage();
}

function ringBlock(stack, info, size) {
  const z = stack.addStack();
  z.size = new Size(size, size);
  z.backgroundImage = ring(info.pct || 0, size, size * 0.09);
  z.layoutVertically(); z.centerAlignContent();
  z.addSpacer();
  const row = z.addStack(); row.addSpacer();
  const p = row.addText(info.pct == null ? "—" : info.pct + "%");
  p.font = Font.boldMonospacedSystemFont(size * 0.26); p.textColor = C.ink; p.minimumScaleFactor = 0.6;
  row.addSpacer();
  const row2 = z.addStack(); row2.addSpacer();
  const l = row2.addText("TODAY"); l.font = Font.semiboldMonospacedSystemFont(size * 0.09); l.textColor = C.faint;
  row2.addSpacer();
  z.addSpacer();
}

function itemRow(stack, it, first, fs) {
  const row = stack.addStack(); row.centerAlignContent(); row.spacing = 7;
  const t = row.addText(it.t); t.font = Font.semiboldMonospacedSystemFont(fs - 1); t.textColor = first ? C.frost : C.muted;
  const d = row.addText("◆"); d.font = Font.systemFont(fs - 6); d.textColor = dot(it);
  const n = row.addText(it.title); n.font = first ? Font.semiboldSystemFont(fs) : Font.systemFont(fs); n.textColor = C.ink; n.lineLimit = 1;
}

function emptyLine(stack, info, fs) {
  const msg = info.total && info.done >= info.total ? "All done for today"
    : info.missed ? `Nothing scheduled ahead · ${info.missed} still open` : "Nothing left today";
  const e = stack.addText(msg); e.font = Font.systemFont(fs); e.textColor = C.muted;
}

function build(res, family) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());

  if (res.error) {
    const t = w.addText(family.startsWith("accessory") ? "Zeus: " + res.error : "ZΣVS\n" + res.error);
    t.font = Font.systemFont(12); t.textColor = C.muted;
    return w;
  }
  const info = today(res);

  if (family === "accessoryCircular") {
    const g = w.addText(info.pct == null ? "—" : info.pct + "%"); g.font = Font.boldMonospacedSystemFont(16); g.centerAlignText();
    return w;
  }
  if (family === "accessoryRectangular") {
    const h = w.addText(`ZΣVS ${info.pct ?? "—"}% · ${info.done}/${info.total}`); h.font = Font.boldMonospacedSystemFont(12);
    const n = info.next[0];
    const l = w.addText(n ? `${n.t} ${n.title}` : (info.total && info.done >= info.total ? "All done" : "Nothing left today"));
    l.font = Font.systemFont(13); l.lineLimit = 2;
    return w;
  }

  w.setPadding(14, 16, 14, 16);
  if (family === "small") {
    ringBlock(w, info, 74);
    w.addSpacer(8);
    const n = info.next[0];
    if (n) itemRow(w, n, true, 12); else emptyLine(w, info, 12);
    return w;
  }

  // medium (also used for large)
  const top = w.addStack(); top.centerAlignContent(); top.spacing = 14;
  const left = top.addStack(); left.layoutVertically(); left.centerAlignContent();
  ringBlock(left, info, 92);
  left.addSpacer(6);
  const cnt = left.addText(`${info.done} / ${info.total} DONE`); cnt.font = Font.semiboldMonospacedSystemFont(10); cnt.textColor = C.muted;

  const right = top.addStack(); right.layoutVertically(); right.spacing = 6;
  const hd = right.addStack();
  const a = hd.addText("NEXT UP"); a.font = Font.boldMonospacedSystemFont(10); a.textColor = C.frost;
  hd.addSpacer();
  const b = hd.addText(res.stale ? "OFFLINE" : info.label); b.font = Font.boldMonospacedSystemFont(10); b.textColor = res.stale ? C.amber : C.faint;
  if (info.next.length) info.next.slice(0, 4).forEach((it, i) => itemRow(right, it, i === 0, 13));
  else emptyLine(right, info, 13);
  right.addSpacer();
  return w;
}

async function main() {
  let token = Keychain.contains(TOKEN_KEY) ? Keychain.get(TOKEN_KEY) : null;
  if (config.runsInApp) {
    if (!token) token = await setupToken();
    else {
      const m = new Alert();
      m.title = "Zeus widget"; m.message = "Token saved.";
      m.addAction("Show preview"); m.addAction("Replace token"); m.addDestructiveAction("Remove token"); m.addCancelAction("Close");
      const c = await m.presentSheet();
      if (c === 1) token = await setupToken();
      if (c === 2) { Keychain.remove(TOKEN_KEY); return; }
      if (c !== 0 && c !== 1) return;
    }
  }
  const res = token ? await load(token) : { error: "Open the script in Scriptable to add your token." };
  const widget = build(res, config.widgetFamily || "medium");
  if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget);
  else await widget.presentMedium();
}
await main();
Script.complete();
