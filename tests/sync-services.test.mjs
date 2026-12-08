import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toServices } from "../scripts/sync-services.mjs";

test("区分ごとにまとめ、注記・非表示・空欄の金額を扱う", () => {
  const csv = '区分,項目,説明,金額,単位,表示\nA,録音,"説明, カンマ入り","4,000",曲,TRUE\nA,隠す,,100,曲,FALSE\nB,編曲,,,,TRUE\n注記,税抜です。,,,,TRUE\n,,,,,\n';
  const d = toServices(parseCsv(csv));
  assert.deepEqual(d.sections.map((s) => s.title), ["A", "B"]);
  assert.deepEqual(d.sections[0].items, [{ name: "録音", note: "説明, カンマ入り", price: 4000, unit: "曲" }]);
  assert.equal(d.sections[1].items[0].price, null);
  assert.deepEqual(d.notes, ["税抜です。"]);
});

test("表示できる行がなければ中止する", () => {
  assert.throws(() => toServices(parseCsv("区分,項目\n注記,だけ\n")));
});
