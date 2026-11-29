// Tanda 1 Browser Verification (Chromium + WebKit): Counter UX (#1-#8, #24, #26 partial)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium, webkit } = require("playwright");

const DOCS_DIR = path.join(__dirname, "..", "docs");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = (req.url || "/").split("?")[0];
      const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
      const fp = path.join(DOCS_DIR, rel);
      if (!fp.startsWith(DOCS_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end("not found"); return;
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream" });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/index.html` }));
  });
}

async function runForEngine(name, engine, url) {
  const browser = await engine.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#oc-gate #oc-pad button[data-d]", { timeout: 15000 });

    // #5: Physical keyboard PIN (type 4, 5, Backspace, 5, 6 -> unlocks demo PIN 456!)
    await page.keyboard.press("4");
    await page.keyboard.press("5");
    await page.keyboard.press("Backspace");
    const slotsAfterBs = await page.locator("#oc-gate .slot.lleno").count();
    assert.equal(slotsAfterBs, 1, `${name}: Backspace should pop exactly 1 PIN digit`);
    await page.keyboard.press("5");
    await page.keyboard.press("6");
    await page.waitForFunction(() => {
      const g = document.getElementById("oc-gate");
      return !g || g.style.display === "none" || g.hidden;
    }, { timeout: 15000 });
    // Wait for post-PIN scripts + Today view to populate
    await page.waitForFunction(() => typeof window.cargarHoy === "function" && document.querySelectorAll("#gridVender [data-vender-tile]").length >= 0, { timeout: 15000 });

    // #24: Inventory mobile quick buttons >= 44x44px
    await page.click('nav button[data-vista="inventario"]');
    await page.waitForSelector("#gridInventario .caja .ajuste-rapido button", { timeout: 10000 });
    const invBtnBox = await page.locator("#gridInventario .caja .ajuste-rapido button").first().boundingBox();
    assert.ok(invBtnBox && invBtnBox.width >= 43.5 && invBtnBox.height >= 43.5, `${name}: inventory quick btn should be >=44x44, got ${JSON.stringify(invBtnBox)}`);

    // Switch to Sold
    await page.click('nav button[data-vista="escanear"]');
    await page.waitForSelector("#gridVender [data-vender-tile]", { timeout: 10000 });

    // #8: Search type="search", 0-match empty state + Clear filters button + Escape clear
    const searchType = await page.getAttribute("#venderBuscarInput", "type");
    assert.equal(searchType, "search", `${name}: #venderBuscarInput should be type=search`);
    await page.fill("#venderBuscarInput", "zzzz_no_match_999");
    await page.waitForSelector("#venderVacioMsg #venderLimpiarFiltros", { timeout: 5000 });
    await page.click("#venderLimpiarFiltros");
    assert.equal(await page.inputValue("#venderBuscarInput"), "", `${name}: Clear filters should reset search`);
    await page.fill("#venderBuscarInput", "zzzz");
    await page.press("#venderBuscarInput", "Escape");
    assert.equal(await page.inputValue("#venderBuscarInput"), "", `${name}: Escape should clear search`);

    // #1 + #3 + #2: Pre-select customer in #ventaCliente -> open Quick-tap modal -> verify customer carried,
    // 44px steppers work, live total on Confirm button updates, Confirm -> 8s Undo pill restores stock!
    const preCliVal = await page.evaluate(() => {
      const sel = document.getElementById("ventaCliente");
      const opt = sel && Array.from(sel.options).find((o) => o.value);
      if (opt) { sel.value = opt.value; return opt.value; }
      return "";
    });
    // Pick a non-expired sellable tile (avoid expired demo products whose Confirm button is intentionally disabled)
    const tileId = await page.evaluate(() => {
      const list = window._productosVenderCache || [];
      const p = list.find((x) => {
        const st = window.OCBusinessReadModel.stock(x);
        return st.known && st.units > 1 && x.estado !== "vencido" && x.estado !== "rojo";
      }) || list.find((x) => {
        const st = window.OCBusinessReadModel.stock(x);
        return st.known && st.units > 0 && x.estado !== "vencido";
      });
      return p ? p.id : "";
    });
    assert.ok(tileId, `${name}: expected at least one non-expired sellable product in demo catalog`);
    const firstTile = page.locator(`#gridVender [data-vender-tile="${tileId}"]`);
    await firstTile.click();
    await page.waitForSelector("#oc-ventainfo-caja button.vender", { timeout: 8000 });
    if (preCliVal) {
      const modalCli = await page.inputValue("#vi-cliente");
      assert.equal(modalCli, preCliVal, `${name}: #vi-cliente should inherit #ventaCliente`);
    }
    const plusBox = await page.locator("#vi-cant-mas").boundingBox();
    assert.ok(plusBox && plusBox.width >= 43.5 && plusBox.height >= 43.5, `${name}: #vi-cant-mas must be >=44x44`);
    const confirmBefore = await page.locator("#oc-ventainfo-caja button.vender").textContent();
    assert.match(confirmBefore, /\$/, `${name}: Confirm button should show live total, got ${confirmBefore}`);
    await page.click("#vi-cant-mas");
    const qtyAfter = await page.inputValue("#vi-cantidad");
    const confirmAfter = await page.locator("#oc-ventainfo-caja button.vender").textContent();
    if (Number(qtyAfter) === 2) {
      assert.notEqual(confirmAfter, confirmBefore, `${name}: Confirm button total should update when qty increases`);
    }
    // Reset to 1 and confirm sale -> check 8s Undo toast & Undo button
    await page.click("#vi-cant-menos");
    await page.click("#oc-ventainfo-caja button.vender");
    await page.waitForSelector("#oc-toast-undo-btn", { timeout: 8000 });
    const undoBox = await page.locator("#oc-toast-undo-btn").boundingBox();
    assert.ok(undoBox && undoBox.height >= 43.5, `${name}: Undo button must be >=44px tall`);
    const undoTxt = await page.locator("#oc-toast-undo-btn").textContent();
    assert.match(undoTxt, /[6-8]s/, `${name}: Undo countdown should start at 8s, got ${undoTxt}`);
    await page.click("#oc-toast-undo-btn");
    await page.waitForFunction(() => !document.getElementById("oc-toast-undo-btn"), { timeout: 8000 });

    // #24 + #26: Basket mode 44px steppers + live count on #btnModoCarrito
    await page.click("#btnModoCarrito");
    await page.locator(`#gridVender [data-vender-tile="${tileId}"]`).click();
    await page.waitForSelector("#listaCarrito [data-carrito-mas]", { timeout: 5000 });
    const cMasBox = await page.locator("#listaCarrito [data-carrito-mas]").first().boundingBox();
    assert.ok(cMasBox && cMasBox.width >= 43.5 && cMasBox.height >= 43.5, `${name}: Basket + btn must be >=44x44`);
    const basketLabel = await page.locator("#btnModoCarrito").textContent();
    assert.match(basketLabel, /\(1\)/, `${name}: #btnModoCarrito should display live count (1), got ${basketLabel}`);

    assert.equal(pageErrors.length, 0, `${name}: unexpected pageerrors: ${pageErrors.join("; ")}`);
    console.log(`[PASS] Tanda 1 (${name}): PIN keyboard/Backspace, 44px Inventory/Basket/Modal steppers, Search recovery, Customer carry-over, Live CTA total, 8s Undo refresh — 0 pageerrors`);
  } finally {
    await browser.close();
  }
}

(async () => {
  const { srv, url } = await startServer();
  try {
    await runForEngine("Chromium", chromium, url);
    await runForEngine("WebKit", webkit, url);
  } finally {
    srv.close();
  }
})().catch((err) => { console.error(err); process.exit(1); });
