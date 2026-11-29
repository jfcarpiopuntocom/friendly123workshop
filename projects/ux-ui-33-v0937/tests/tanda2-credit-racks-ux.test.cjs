// Tanda 2 Browser Verification (Chromium + WebKit): Credit, Racks, Forms, Expenses & Touch Targets (#9-#20, #25)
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
    const dialogs = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("dialog", async (d) => { dialogs.push(d.message()); await d.dismiss(); });

    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#oc-gate #oc-pad button[data-d]", { timeout: 15000 });
    await page.keyboard.press("4");
    await page.keyboard.press("5");
    await page.keyboard.press("6");
    await page.waitForFunction(() => {
      const g = document.getElementById("oc-gate");
      return !g || g.style.display === "none" || g.hidden;
    }, { timeout: 15000 });
    await page.waitForFunction(() => typeof window.fiarCliente === "function" && typeof window.abonarCliente === "function", { timeout: 15000 });

    // #20 + #25: Form attributes & header lang pill >= 44px
    const attrs = await page.evaluate(() => ({
      invSearch: document.getElementById("inputBuscarInventario")?.getAttribute("enterkeyhint"),
      scanAuto: document.getElementById("inputEscaner")?.getAttribute("autocorrect"),
      perchaDec: document.getElementById("perchaComision")?.getAttribute("inputmode"),
      gastoDec: document.getElementById("gastoMonto")?.getAttribute("inputmode"),
      gastoNext: document.getElementById("gastoConcepto")?.getAttribute("enterkeyhint"),
      mensDec: document.getElementById("inputGastosMensuales")?.getAttribute("inputmode"),
    }));
    assert.equal(attrs.invSearch, "search", `${name}: #inputBuscarInventario enterkeyhint=search`);
    assert.equal(attrs.scanAuto, "off", `${name}: #inputEscaner autocorrect=off`);
    assert.equal(attrs.perchaDec, "decimal", `${name}: #perchaComision inputmode=decimal`);
    assert.equal(attrs.gastoDec, "decimal", `${name}: #gastoMonto inputmode=decimal`);
    assert.equal(attrs.gastoNext, "next", `${name}: #gastoConcepto enterkeyhint=next`);
    assert.equal(attrs.mensDec, "decimal", `${name}: #inputGastosMensuales inputmode=decimal`);

    const langBox = await page.locator(".oc-lang-btn").first().boundingBox();
    assert.ok(langBox && langBox.height >= 43.5, `${name}: .oc-lang-btn must be >=44px tall, got ${JSON.stringify(langBox)}`);

    // #12: Partial purchases sorted first in vistaCarteraSegunRol
    const parcialFirst = await page.evaluate(() => {
      const v = window.AMG.Cartera.vistaCarteraSegunRol({
        saldo: -50, integridad: "ok", conflictosAplicacion: 0, conflictosIdentidadExperimental: 0,
        movimientos: [
          { tipo: "cargo", cargoKey: "c1", motivo: "Full", fecha: "2026-11-01", monto: 30, pendiente: 30, estado: "pendiente" },
          { tipo: "cargo", cargoKey: "c2", motivo: "Half", fecha: "2026-11-02", monto: 20, pendiente: 10, estado: "parcial" },
        ],
      }, "dueno");
      return v.consumosPendientes.map((x) => x.cargoKey);
    });
    assert.deepEqual(parcialFirst, ["c2", "c1"], `${name}: partial purchase must sort first`);

    // #13 + #9 + #10 + #11: Customers -> fiar validation without 1s lock -> Enter submit -> abonar quick pills & live hint -> filter empty state
    await page.click('nav button[data-vista="clientes"]');
    await page.waitForSelector("#listaClientes", { timeout: 10000 });
    const cid = await page.evaluate(async () => {
      const list = await (await fetch("/api/clientes")).json();
      const arr = Array.isArray(list) ? list : (list.clientes || []);
      return arr[0] ? arr[0].id : "";
    });
    assert.ok(cid, `${name}: expected a demo customer`);

    // Open modalFiar and submit invalid empty amount -> button must NOT disable, #pp-monto focused
    await page.evaluate((id) => window.fiarCliente(id, "Demo Customer"), cid);
    await page.waitForSelector("#pp-modal-fiar #pp-ok", { timeout: 5000 });
    await page.click("#pp-ok");
    const fiarCheck = await page.evaluate(() => ({
      disabled: document.getElementById("pp-ok")?.disabled,
      activeId: document.activeElement?.id,
      msg: document.getElementById("pp-msg")?.textContent || "",
    }));
    assert.equal(fiarCheck.disabled, false, `${name}: #pp-ok must NOT lock on invalid validation`);
    assert.equal(fiarCheck.activeId, "pp-monto", `${name}: invalid validation should focus #pp-monto`);
    assert.ok(fiarCheck.msg.length > 0, `${name}: validation message should appear`);

    // Enter valid credit and submit with Enter
    await page.fill("#pp-monto", "25");
    await page.fill("#pp-motivo", "Workshop test credit");
    await page.press("#pp-motivo", "Enter");
    await page.waitForFunction(() => !document.getElementById("pp-modal-fiar"), { timeout: 8000 });

    // Open modalAbonar -> verify customer name in <h3>, Pay full pill >=44px, live selection hint
    await page.evaluate((id) => window.abonarCliente(id, "Maria Perez"), cid);
    await page.waitForSelector("#pp-modal-abono #pp-ab-quick [data-pp-quick]", { timeout: 8000 });
    const h3Txt = await page.locator("#pp-modal-abono h3").textContent();
    assert.match(h3Txt, /Maria Perez/, `${name}: modalAbonar h3 should show customer name, got ${h3Txt}`);
    const quickBox = await page.locator("#pp-ab-quick [data-pp-quick]").first().boundingBox();
    assert.ok(quickBox && quickBox.height >= 43.5, `${name}: Pay full pill must be >=44px tall`);
    await page.locator("#pp-ab-quick [data-pp-quick]").first().click();
    assert.ok(Number(await page.inputValue("#pp-ab-monto")) >= 25, `${name}: Pay full pill should populate amount`);
    const chipCount = await page.locator("#pp-ab-consumos .pp-chip").count();
    if (chipCount > 0) {
      await page.locator("#pp-ab-consumos .pp-chip").first().click();
      await page.fill("#pp-ab-monto", "10");
      const hintTxt = await page.locator("#pp-ab-partial-hint").textContent();
      assert.match(hintTxt, /Selected:|Elegido:/, `${name}: live hint should show selection summary, got ${hintTxt}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("pp-modal-abono"), { timeout: 5000 });

    // #11: Filter empty state on "Behind" if none behind -> verify #pp-filtro-vacio + Show all reset
    const behindBtn = page.locator('#pp-filtro button[data-f="atrasados"]');
    if (await behindBtn.count()) {
      await behindBtn.click();
      await page.waitForTimeout(300);
      const emptyExists = await page.locator("#pp-filtro-vacio #pp-filtro-reset").count();
      if (emptyExists) {
        await page.click("#pp-filtro-reset");
        await page.waitForFunction(() => !document.getElementById("pp-filtro-vacio"), { timeout: 5000 });
      }
    }

    // #14 + #15: Inventory -> Add product auto-focus & Escape close + Stock modal +5 preset chip
    await page.click('nav button[data-vista="inventario"]');
    await page.waitForSelector("#gridInventario .caja", { timeout: 10000 });
    await page.evaluate(() => window.abrirAltaProducto());
    await page.waitForSelector("#modalFicha.activo #np-barcode", { timeout: 5000 });
    await page.waitForTimeout(60);
    const activeAlta = await page.evaluate(() => document.activeElement?.id);
    assert.equal(activeAlta, "np-barcode", `${name}: abrirAltaProducto should auto-focus #np-barcode`);
    const cerrarBox = await page.locator("#cerrarModalFicha").boundingBox();
    assert.ok(cerrarBox && cerrarBox.width >= 43.5 && cerrarBox.height >= 43.5, `${name}: #cerrarModalFicha must be >=44x44`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalFicha")?.classList.contains("activo"), { timeout: 5000 });

    const stockRes = await page.evaluate(() => {
      const p = window.pedirCantidadStock();
      return new Promise((resolve) => {
        setTimeout(() => {
          const btn = document.querySelector('#oc-cantidad-modal [data-cant-preset="5"]');
          const rect = btn ? btn.getBoundingClientRect() : null;
          if (btn) btn.click();
          p.then((val) => resolve({ val, h: rect ? rect.height : 0 }));
        }, 50);
      });
    });
    assert.deepEqual(stockRes.val, { modo: "sumar", n: 5 }, `${name}: +5 preset chip should resolve {modo:"sumar", n:5}`);
    assert.ok(stockRes.h >= 43.5, `${name}: +5 preset chip must be >=44px tall`);

    // #16: Expenses Enter batch flow
    await page.click('nav button[data-vista="gastos"]');
    await page.waitForSelector("#gastoConcepto", { timeout: 10000 });
    await page.fill("#gastoConcepto", "Workshop coffee");
    await page.press("#gastoConcepto", "Enter");
    assert.equal(await page.evaluate(() => document.activeElement?.id), "gastoMonto", `${name}: Enter on #gastoConcepto must focus #gastoMonto`);
    await page.fill("#gastoMonto", "4.50");
    await page.press("#gastoMonto", "Enter");
    await page.waitForFunction(() => (document.getElementById("gastoMsg")?.textContent || "").includes("Expense recorded"), { timeout: 8000 });
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => document.activeElement?.id), "gastoConcepto", `${name}: after saving expense, focus should return to #gastoConcepto`);

    // #17 + #18 + #19 + #25: Shelves touch targets, sessionStorage sort, inline rename error (0 alert), folder search
    await page.click('nav button[data-vista="perchas"]');
    await page.waitForSelector("#vp-grid .vp-carpeta", { timeout: 10000 });
    const sortBox = await page.locator('#vp-orden [data-ord-percha-col="cumplimiento"]').boundingBox();
    assert.ok(sortBox && sortBox.height >= 43.5, `${name}: shelf sort button must be >=44px tall`);
    await page.click('#vp-orden [data-ord-percha-col="cumplimiento"]');
    const savedSort = await page.evaluate(() => JSON.parse(sessionStorage.getItem("f123_vp_orden") || "null"));
    assert.equal(savedSort?.col, "cumplimiento", `${name}: shelf sort should persist in sessionStorage`);

    const openBtnBox = await page.locator("#vp-grid button[data-vp-abrir]").first().boundingBox();
    const fotoBtnBox = await page.locator("#vp-grid button[data-vp-foto]").first().boundingBox();
    const renBtnBox = await page.locator("#vp-grid button[data-vp-rename]").first().boundingBox();
    assert.ok(openBtnBox && openBtnBox.height >= 43.5, `${name}: [data-vp-abrir] must be >=44px tall`);
    assert.ok(fotoBtnBox && fotoBtnBox.width >= 43.5 && fotoBtnBox.height >= 43.5, `${name}: [data-vp-foto] must be >=44x44`);
    assert.ok(renBtnBox && renBtnBox.width >= 43.5 && renBtnBox.height >= 43.5, `${name}: [data-vp-rename] must be >=44x44`);

    // #18: Empty rename must show inline #vp-g-msg (ZERO native alert!)
    await page.locator("#vp-grid button[data-vp-rename]").first().click();
    await page.waitForSelector("#vp-g-nombre", { timeout: 5000 });
    await page.fill("#vp-g-nombre", "");
    await page.click("#vp-g-renombrar");
    const renErr = await page.locator("#vp-g-msg").textContent();
    assert.ok(renErr && renErr.trim().length > 0, `${name}: empty rename should show inline #vp-g-msg`);
    assert.equal(dialogs.length, 0, `${name}: expected ZERO native alert() dialogs, got ${JSON.stringify(dialogs)}`);
    await page.click("#vp-g-cerrar");

    // #17: Open first shelf folder; if >4 items verify inline search + low-stock toggle
    await page.locator("#vp-grid button[data-vp-abrir]").first().click();
    await page.waitForSelector("#vp-carpeta-modal #vp-carpeta-grid", { timeout: 8000 });
    const prodCount = await page.locator("#vp-carpeta-grid [data-vp-prod]").count();
    if (prodCount > 4) {
      await page.waitForSelector("#vp-carpeta-buscar", { timeout: 5000 });
      await page.fill("#vp-carpeta-buscar", "zzzz_no_match");
      await page.waitForSelector("#vp-carpeta-vacio", { timeout: 5000 });
      await page.press("#vp-carpeta-buscar", "Escape");
      assert.equal(await page.inputValue("#vp-carpeta-buscar"), "", `${name}: Escape should clear folder search`);
    }

    assert.equal(pageErrors.length, 0, `${name}: unexpected pageerrors: ${pageErrors.join("; ")}`);
    console.log(`[PASS] Tanda 2 (${name}): Credit modals/quick-pills/live-hint, Partial-first, Stock +5 chip, Alta focus/Esc, Expenses Enter batch, Shelves 44px/sort/inline-msg/search — 0 pageerrors, 0 alerts`);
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
