// Google スプレッドシート「公式サイト 料金表」を読み、content/services.json を作る。
//
//   GOOGLE_ACCESS_TOKEN   Drive を読むアクセストークン（ブログ同期と同じ）
//   SERVICES_SHEET_ID     スプレッドシートの ID（未指定なら site.config.json の servicesSheetId）
//   SERVICES_SOURCE_CSV   （テスト用）Drive の代わりにこの CSV を読む
//
// シートの列: 区分 | 項目 | 説明 | 金額（税抜・円） | 単位 | サイトに表示
//   - 行の並び順がそのままサイトの表示順。区分ごとに見出しを作る
//   - 区分「注記」の行は、項目の文章をページ下の注意書きとして出す
//   - 金額が空欄なら「お見積り」と表示
//   - 「サイトに表示」が FALSE の行は出さない
import { readFileSync, writeFileSync } from "node:fs";

const OUT = process.env.SERVICES_OUT || "content/services.json";
const conf = JSON.parse(readFileSync("site.config.json", "utf8"));

export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function toServices(rows) {
  const [, ...body] = rows; // 1行目は見出し
  const sections = [], notes = [];
  for (const r of body) {
    const [cat = "", name = "", note = "", price = "", unit = "", show = ""] = r.map((v) => (v ?? "").trim());
    if (!cat && !name) continue;
    if (/^(false|no|×|x|0)$/i.test(show)) continue;
    if (cat === "注記") { if (name) notes.push(name); continue; }
    if (!name) continue;
    const yen = price.replace(/[^\d]/g, "");
    let sec = sections.find((s) => s.title === (cat || "Services"));
    if (!sec) sections.push(sec = { title: cat || "Services", items: [] });
    sec.items.push({ name, note, price: yen ? Number(yen) : null, unit });
  }
  if (!sections.length) throw new Error("料金表に表示できる行がありません（空のまま公開しないよう中止）");
  return { sections, notes };
}

async function loadCsv() {
  if (process.env.SERVICES_SOURCE_CSV) return readFileSync(process.env.SERVICES_SOURCE_CSV, "utf8");
  const token = process.env.GOOGLE_ACCESS_TOKEN, id = process.env.SERVICES_SHEET_ID || conf.servicesSheetId;
  if (!token || !id) throw new Error("GOOGLE_ACCESS_TOKEN と SERVICES_SHEET_ID（または site.config.json の servicesSheetId）が必要です");
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text%2Fcsv`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`料金表の書き出しに失敗: ${r.status} ${await r.text()}`);
  return r.text();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = toServices(parseCsv(await loadCsv()));
  const json = JSON.stringify(data, null, 2) + "\n";
  let old = ""; try { old = readFileSync(OUT, "utf8"); } catch {}
  if (old === json) console.log("料金表: 変更なし");
  else { writeFileSync(OUT, json); console.log(`料金表: 更新（${data.sections.map((s) => `${s.title} ${s.items.length}件`).join(" / ")}、注記 ${data.notes.length}件）`); }
}
