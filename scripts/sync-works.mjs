// Google スプレッドシート「公式サイト 作品リスト」を読み、content/works.json とジャケット画像を作る。
//
//   GOOGLE_ACCESS_TOKEN  Drive を読むアクセストークン（ブログ同期と同じ）
//   WORKS_SHEET_ID       スプレッドシートの ID（未指定なら site.config.json の worksSheetId）
//   WORKS_SOURCE_CSV     （テスト用）Drive の代わりにこの CSV を読む。Drive の画像はダウンロードしない
//
// 列（1行目の見出し名で探すので、列の順番は入れ替えても大丈夫）
//   ID / 発売日 / 種別 / タイトル / アーティスト / キャッチコピー / ジャケット画像 / 価格（税込・円）/ 品番
//   / 購入・再生リンク / 収録曲 / クレジット / 解説 / 備考 / サイトに表示
//
// セルの書き方
//   ジャケット画像  Google Drive の画像のリンク（共有フォルダに置いたもの）か、サイト内のパス（/assets/img/…）
//   購入・再生リンク 1行に1つ。「ボタン名 | URL」または URL だけ（ボタン名は自動）
//   収録曲         1行に1曲。「Disc 2」「DISC 2: タイトル」の行でディスクを分ける。先頭の「1.」は不要
//   クレジット      1行に1つ。「役割: 名前」
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "./sync-services.mjs";

const OUT = process.env.WORKS_OUT || "content/works.json";
const IMG = process.env.WORKS_IMG || "content/works/img";
const conf = JSON.parse(readFileSync("site.config.json", "utf8"));
const token = process.env.GOOGLE_ACCESS_TOKEN;

const COLS = { id: "ID", date: "発売日", type: "種別", title: "タイトル", artist: "アーティスト", catch: "キャッチコピー", image: "ジャケット画像",
  price: "価格", catalog: "品番", links: "購入・再生リンク", tracks: "収録曲", credits: "クレジット", description: "解説", notes: "備考", show: "サイトに表示" };

export const slugify = (s) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const lines = (s) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
export function normDate(s) {
  const m = s.trim().match(/^(\d{4})(?:[-/.年](\d{1,2})(?:[-/.月](\d{1,2}))?)?/);
  if (!m) return "";
  return [m[1], m[2]?.padStart(2, "0"), m[3]?.padStart(2, "0")].filter(Boolean).join("-");
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const autoLabel = (u) => ({ "youtube.com": "YouTube", "youtu.be": "YouTube", "music.youtube.com": "YouTube Music", "open.spotify.com": "Spotify", "music.apple.com": "Apple Music",
  "music.amazon.co.jp": "Amazon Music", "linkcloud.mu": "購入 / 再生する", "bandcamp.com": "Bandcamp" })[host(u)] || (host(u).endsWith("bandcamp.com") ? "Bandcamp" : "購入 / 再生する");
export function parseLinks(s) {
  return lines(s).map((l) => {
    const m = l.match(/^(.*?)\s*[|｜]\s*(https?:\/\/\S+)$/) || l.match(/^(.*?)\s+(https?:\/\/\S+)$/);
    const [label, url] = m ? [m[1].trim(), m[2]] : ["", l];
    return /^https?:\/\//.test(url) ? { label: label || autoLabel(url), url } : null;
  }).filter(Boolean);
}
export function parseTracks(s) {
  const discs = [];
  for (const l of lines(s)) {
    const d = l.match(/^(disc|disk|cd|ディスク)\s*(\d+)\s*[:：]?\s*(.*)$/i);
    if (d) { discs.push({ title: d[3] || `Disc ${d[2]}`, tracks: [] }); continue; }
    if (!discs.length) discs.push({ title: "", tracks: [] });
    discs.at(-1).tracks.push(l.replace(/^\d+\s*[.)．、]\s*/, ""));
  }
  return discs.filter((d) => d.tracks.length);
}
export const parseCredits = (s) => lines(s).map((l) => { const m = l.match(/^(.+?)\s*[:：]\s*(.+)$/); return m ? { role: m[1], name: m[2] } : { role: "", name: l }; });
const driveId = (s) => (s.match(/\/d\/([-\w]{20,})/) || s.match(/[?&]id=([-\w]{20,})/) || s.match(/^([-\w]{25,})$/))?.[1] || "";

export function toWorks(rows) {
  const [hdr, ...body] = rows;
  const idx = Object.fromEntries(Object.entries(COLS).map(([k, name]) => [k, hdr.findIndex((h) => h.trim().startsWith(name))]));
  if (idx.title < 0) throw new Error("「タイトル」列が見つかりません");
  const get = (r, k) => (idx[k] >= 0 ? (r[idx[k]] ?? "") : "").trim();
  const seen = new Set(), works = [];
  body.forEach((r, i) => {
    const title = get(r, "title");
    if (!title || /^(false|no|×|x|0)$/i.test(get(r, "show"))) return;
    let id = slugify(get(r, "id")) || slugify(title) || `work-${i + 1}`;
    while (seen.has(id)) id += "-2";
    seen.add(id);
    const yen = get(r, "price").replace(/[^\d]/g, "");
    works.push({ id, date: normDate(get(r, "date")), type: get(r, "type"), title, artist: get(r, "artist"), catch: get(r, "catch"),
      imageSource: get(r, "image"), price: yen ? Number(yen) : null, catalog: get(r, "catalog"), links: parseLinks(get(r, "links")),
      discs: parseTracks(get(r, "tracks")), credits: parseCredits(get(r, "credits")), description: get(r, "description"), notes: get(r, "notes"), row: i });
  });
  if (!works.length) throw new Error("作品リストに表示できる行がありません（空のまま公開しないよう中止）");
  // 新しい順。同じ日付ならシートの上にある行を先に
  works.sort((a, b) => b.date.localeCompare(a.date) || a.row - b.row);
  return works.map(({ row, ...w }) => w);
}

async function loadCsv() {
  if (process.env.WORKS_SOURCE_CSV) return readFileSync(process.env.WORKS_SOURCE_CSV, "utf8");
  const id = process.env.WORKS_SHEET_ID || conf.worksSheetId;
  if (!token || !id) throw new Error("GOOGLE_ACCESS_TOKEN と WORKS_SHEET_ID（または site.config.json の worksSheetId）が必要です");
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text%2Fcsv`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`作品リストの書き出しに失敗: ${r.status} ${await r.text()}`);
  return r.text();
}

// Drive の画像を content/works/img/<id>.jpg / .webp に縮小して保存。前回と同じ版ならダウンロードしない
async function resolveImages(works, previous) {
  const prev = Object.fromEntries((previous || []).map((w) => [w.id, w]));
  let sharp = null;
  try { sharp = (await import("sharp")).default; } catch {}
  mkdirSync(IMG, { recursive: true });
  const keep = new Set();
  for (const w of works) {
    const src = w.imageSource; delete w.imageSource;
    w.image = null;
    if (!src) continue;
    if (src.startsWith("/")) { w.image = src; continue; }
    const fid = driveId(src);
    if (!fid) { console.warn(`「${w.title}」のジャケット画像を読めません: ${src}`); continue; }
    const p = prev[w.id], files = [`${w.id}.jpg`, `${w.id}.webp`];
    if (!token || !sharp) {  // テスト時など: 前回の画像があれば使い続ける
      if (p?.image && existsSync(join(IMG, `${w.id}.jpg`))) { w.image = p.image; w.imageVersion = p.imageVersion; files.forEach((f) => keep.add(f)); }
      continue;
    }
    const meta = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}?fields=modifiedTime,mimeType&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    if (!meta.ok) { console.warn(`「${w.title}」のジャケット画像にアクセスできません（${meta.status}）。共有フォルダに置いてあるか確認してください`); continue; }
    const { modifiedTime } = await meta.json();
    const version = `${fid}@${modifiedTime}`;
    files.forEach((f) => keep.add(f));
    w.image = `/assets/works/${w.id}.jpg`; w.imageVersion = version;
    if (p?.imageVersion === version && existsSync(join(IMG, `${w.id}.jpg`))) continue;
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) { console.warn(`「${w.title}」のジャケット画像のダウンロードに失敗（${r.status}）`); w.image = null; continue; }
    const img = sharp(Buffer.from(await r.arrayBuffer())).rotate().resize({ width: 1000, height: 1000, fit: "cover", withoutEnlargement: true });
    await img.clone().jpeg({ quality: 84, mozjpeg: true }).toFile(join(IMG, `${w.id}.jpg`));
    await img.clone().webp({ quality: 82 }).toFile(join(IMG, `${w.id}.webp`));
    console.log(`画像を更新: ${w.title}`);
  }
  for (const f of readdirSync(IMG)) if (!keep.has(f)) rmSync(join(IMG, f));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const works = toWorks(parseCsv(await loadCsv()));
  let old = "", previous = null;
  try { old = readFileSync(OUT, "utf8"); previous = JSON.parse(old); } catch {}
  await resolveImages(works, previous);
  const json = JSON.stringify(works, null, 2) + "\n";
  if (json === old) console.log("作品リスト: 変更なし");
  else { writeFileSync(OUT, json); console.log(`作品リスト: 更新（${works.length}件）`); }
}
