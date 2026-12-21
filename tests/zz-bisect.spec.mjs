// TEMP: find what crashes the phone renderer on blog posts in CI
import { test } from "@playwright/test";
import { readFileSync } from "node:fs";
const css = readFileSync("dist/assets/css/style.css", "utf8");
const mark = css.indexOf("/* =====================================================================\n   ours blanc design system");
const base = css.slice(0, mark), layer = css.slice(mark);
const rules = layer.split("\n").filter((l) => /^[^ /]/.test(l) && l.includes("{"));
const variants = [["full", css], ["no-layer", base], ["no-ob-tokens", css, true]];
const rootBlock = layer.slice(layer.indexOf(":root {"), layer.indexOf("}", layer.indexOf(":root {")) + 1);
for (const decl of rootBlock.match(/--[\w-]+:\s*[^;]+;/g)) variants.push([`minus ${decl}`, css.replace(rootBlock, rootBlock.replace(decl, ""))]);
variants.push(["no-concat", css + "\n.pc-title,.post-title,.prose h1,.prose h2,.prose h3{font-family:var(--ob-font-display)}"]);
variants.push(["no-text-wrap", css + "\n*{text-wrap:wrap !important}"]);
test("bisect", async ({ browser }, info) => {
  test.skip(info.project.name !== "phone");
  test.setTimeout(600000);
  for (const [name, body, noTokens] of variants) {
    const ctx = await browser.newContext({ ...info.project.use });
    const page = await ctx.newPage();
    await page.route(/style\.css$/, (r) => r.fulfill({ body, contentType: "text/css" }));
    if (noTokens) await page.route(/ob-design\.css$/, (r) => r.fulfill({ body: "", contentType: "text/css" }));
    let res = "ok";
    try { await page.goto("/blog/20261111-m-vave-smk-37-pro-ours-blanc-37"); await page.waitForTimeout(300); } catch (e) { res = "CRASH " + e.message.split("\n")[0]; }
    console.log(`BISECT ${res} :: ${name}`);
    await ctx.close();
  }
});
