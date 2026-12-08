import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../scripts/sync-services.mjs";
import { toWorks, parseTracks, parseLinks, normDate } from "../scripts/sync-works.mjs";

test("作品リストを新しい順に読み、収録曲・リンク・クレジットを分ける", () => {
  const works = toWorks(parseCsv(readFileSync("tests/fixtures/works/sheet.csv", "utf8")));
  assert.equal(works[0].id, "faint-traces");
  assert.equal(works[0].date, "2026-09-21");
  assert.equal(works[0].discs[0].tracks.length, 12);
  assert.deepEqual(works[0].links[0], { label: "YouTube", url: "https://www.youtube.com/@yusukemusic0726" });
  assert.equal(works[0].credits[1].role, "Vocals");
  assert.deepEqual(works.map((w) => w.date), [...works.map((w) => w.date)].sort().reverse());
});

test("ディスク分け・番号の除去・日付の書き方", () => {
  assert.deepEqual(parseTracks("Disc 1: Main\n1. A\n2) B\nDISC 2\nC"), [{ title: "Main", tracks: ["A", "B"] }, { title: "Disc 2", tracks: ["C"] }]);
  assert.deepEqual(parseLinks("Spotify | https://open.spotify.com/x\nhttps://linkcloud.mu/a\nメモ"), [{ label: "Spotify", url: "https://open.spotify.com/x" }, { label: "購入 / 再生する", url: "https://linkcloud.mu/a" }]);
  assert.equal(normDate("2026年9月1日"), "2026-09-01");
  assert.equal(normDate("2024"), "2024");
});

test("非表示の行は出さず、IDが空ならタイトルから作る", () => {
  const w = toWorks(parseCsv("ID,発売日,タイトル,サイトに表示\n,2020,Hello World,TRUE\nx,2021,Hidden,FALSE\n"));
  assert.deepEqual(w.map((x) => x.id), ["hello-world"]);
});
