// Tanda 3 Browser & Asset Verification (Chromium + WebKit): Dashboard, CSS, i18n, Help & A11y (#21-#23, #26-#33)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { chromium, webkit } = require("playwright");

const ROOT_DIR = path.join(__dirname, "..");
const DOCS_DIR = path.join(ROOT_DIR, "docs");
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
    srv.listen(0, "127.0.0.1", () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
  });
}

function verifyStaticContracts() {
  const dashJs = fs.readFileSync(path.join(ROOT_DIR, "src", "dashboard", "dashboard-main.js"), "utf8");
  const dashMin = fs.readFileSync(path.join(DOCS_DIR, "dashboard-main.min.js"), "utf8");
  const dashCss = fs.readFileSync(path.join(DOCS_DIR, "dashboard-main.min.css"), "utf8");
  const advJs = fs.readFileSync(path.join(DOCS_DIR, "avanzado-extra.js"), "utf8");
  const ui2Css = fs.readFileSync(path.join(DOCS_DIR, "ui2.css"), "utf8");

  // #21 + #22 + #26 + #27 + #30 contracts in Dashboard
  assert.ok(dashMin.includes("All dates"), "Dashboard bundle should include 'All dates'");
  assert.ok(dashMin.includes("From date") && dashMin.includes("To date"), "Dashboard bundle should include From/To date aria-labels");
  assert.ok(dashMin.includes("volver-pos"), "Dashboard bundle should include local '← POS' link");
  assert.ok(dashJs.includes("Copied ✓") && (dashMin.includes("Copied ✓") || dashMin.includes("Copied \\u2713")), "Dashboard bundle should include Copy button feedback");
  assert.ok(dashMin.includes("Edit sale") && dashMin.includes("Adjust shelf deal"), "Dashboard bundle should include contextual dialog titles");
  assert.ok(dashMin.includes("No sales in this period."), "Dashboard bundle should include empty sales period state");
  assert.ok(dashMin.includes("No sales yet today"), "Dashboard bundle should include Today tile empty state");
  assert.ok(!/<strong>[^<]+<\/strong>[A-Za-zÁÉÍÓÚÑ]/.test(dashJs), "Dashboard cierre footers must not stick text right after </strong>");

  // #23 + #28 Dashboard CSS contracts
  assert.ok(dashCss.includes("font-size:16px") && dashCss.includes("min-height:44px"), "dashboard-main.min.css must enforce 16px & 44px controls");
  assert.ok(dashCss.includes("overscroll-behavior:contain"), "dashboard-main.min.css must include overscroll-behavior:contain");
  assert.ok(dashCss.includes("touch-action:manipulation"), "dashboard-main.min.css must include touch-action:manipulation");

  // #22 + #31 CSV BOM & quote escaping & No target set in avanzado-extra.js
  assert.ok(advJs.includes('"\\uFEFF"') || advJs.includes("'\\uFEFF'"), "avanzado-extra.js must emit real UTF-8 BOM");
  assert.ok(advJs.includes("No target set"), "avanzado-extra.js must show 'No target set' when cumplimientoMeta == null");
  assert.ok(advJs.includes("oc-acct-lock-btn"), "avanzado-extra.js must include Lock accounting button");

  // #29 ui2.css reduced-motion + minmax containment
  assert.ok(ui2Css.includes("minmax(min(300px,100%),1fr)"), "ui2.css must contain 320px grid width");
  assert.ok(ui2Css.includes("animation-duration:0.01ms!important"), "ui2.css reduced-motion must cover animations");
}

async function runForEngine(name, engine, base) {
  const browser = await engine.launch();
  try {
    // Part A: App on 320px narrow viewport with ?ui=2 (#27, #28, #29, #31, #32, #33)
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await page.goto(`${base}/index.html?ui=2`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#oc-gate #oc-pad button[data-d]", { timeout: 15000 });
    await page.keyboard.press("4");
    await page.keyboard.press("5");
    await page.keyboard.press("6");
    await page.waitForFunction(() => {
      const g = document.getElementById("oc-gate");
      return !g || g.style.display === "none" || g.hidden;
    }, { timeout: 15000 });
    await page.waitForFunction(() => window.OCI18n && typeof window.t === "function", { timeout: 15000 });

    // #33: Nav aria-current="page" & type="button" & modal close aria-label
    const a11yStart = await page.evaluate(() => ({
      hoyCurrent: document.querySelector('nav button[data-vista="hoy"]')?.getAttribute("aria-current"),
      navAllButton: Array.from(document.querySelectorAll("nav button")).every((b) => b.getAttribute("type") === "button"),
      cerrarModalAria: document.getElementById("cerrarModal")?.getAttribute("aria-label"),
      cerrarFichaAria: document.getElementById("cerrarModalFicha")?.getAttribute("aria-label"),
      eodColor: getComputedStyle(document.getElementById("eod-msg")).color,
    }));
    assert.equal(a11yStart.hoyCurrent, "page", `${name}: hoy tab should start with aria-current="page"`);
    assert.equal(a11yStart.navAllButton, true, `${name}: all nav buttons must have type="button"`);
    assert.equal(a11yStart.cerrarModalAria, "Close", `${name}: #cerrarModal needs aria-label="Close"`);
    assert.equal(a11yStart.cerrarFichaAria, "Close", `${name}: #cerrarModalFicha needs aria-label="Close"`);
    assert.equal(a11yStart.eodColor, "rgb(30, 41, 59)", `${name}: #eod-msg color must be #1E293B, got ${a11yStart.eodColor}`);

    // #29: 320px UI 2.0 overflow & flow-root check on Inventory + Sold
    await page.click('nav button[data-vista="inventario"]');
    await page.waitForSelector("#gridInventario .caja", { timeout: 10000 });
    const ui2Check = await page.evaluate(() => {
      const caja = document.querySelector("#gridInventario .caja");
      return {
        isUi2: document.documentElement.classList.contains("ui2"),
        display: caja ? getComputedStyle(caja).display : "",
        invAria: document.querySelector('nav button[data-vista="inventario"]')?.getAttribute("aria-current"),
        hoyAria: document.querySelector('nav button[data-vista="hoy"]')?.getAttribute("aria-current"),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert.equal(ui2Check.isUi2, true, `${name}: html.ui2 should be active`);
    assert.equal(ui2Check.display, "flow-root", `${name}: #gridInventario .caja should be display:flow-root`);
    assert.equal(ui2Check.invAria, "page", `${name}: active inventory tab should have aria-current="page"`);
    assert.equal(ui2Check.hoyAria, null, `${name}: inactive hoy tab should not have aria-current`);
    assert.ok(ui2Check.overflow <= 2, `${name}: 320px UI 2.0 should not overflow horizontally, overflow=${ui2Check.overflow}px`);

    // #31 + #32 + #27: Bilingual i18n keys + Help modal has zero sun/moon tip + localized labels
    const enCheck = await page.evaluate(() => ({
      bilingual: window.t("brand.bilingual"),
      saveCust: window.t("sale.btnSaveCustomer"),
      s4: window.t("firststeps.s4"),
      helpX: document.getElementById("oc-help-x")?.getAttribute("aria-label"),
      logoTitle: document.querySelector("#oc-brand-help img")?.getAttribute("title"),
    }));
    assert.equal(enCheck.bilingual, "Truly bilingual", `${name}: EN brand.bilingual must remain English`);
    assert.equal(enCheck.saveCust, "Save customer", `${name}: EN sale.btnSaveCustomer must be specific`);
    assert.match(enCheck.s4, /Go to Sold/, `${name}: EN firststeps.s4 should say 'Go to Sold'`);
    assert.equal(enCheck.helpX, "Close", `${name}: EN #oc-help-x aria-label should be Close`);
    assert.equal(enCheck.logoTitle, "Go to Today", `${name}: EN brandLogo title should be Go to Today`);

    await page.click("#oc-help-btn");
    await page.waitForSelector("#oc-help-modal.abierto #oc-help-body", { timeout: 5000 });
    const helpEn = await page.locator("#oc-help-body").textContent();
    assert.ok(!/sun\/moon/i.test(helpEn), `${name}: EN help should not mention removed sun/moon toggle`);
    await page.click("#oc-help-x");

    // Switch to ES
    await page.click('.oc-lang-btn[data-lang="es"]');
    const esCheck = await page.evaluate(() => ({
      bilingual: window.t("brand.bilingual"),
      saveCust: window.t("sale.btnSaveCustomer"),
      offline: window.t("sync.mini.offline"),
      expIntro: window.t("exp.intro"),
      importIntro: window.t("cust.importIntro"),
      helpX: document.getElementById("oc-help-x")?.getAttribute("aria-label"),
      logoTitle: document.querySelector("#oc-brand-help img")?.getAttribute("title"),
    }));
    assert.equal(esCheck.bilingual, "Realmente bilingüe", `${name}: ES brand.bilingual should be Spanish`);
    assert.equal(esCheck.saveCust, "Guardar cliente", `${name}: ES sale.btnSaveCustomer should be 'Guardar cliente'`);
    assert.equal(esCheck.offline, "Sin conexión", `${name}: ES sync.mini.offline should be 'Sin conexión'`);
    assert.match(esCheck.expIntro, /dólar/, `${name}: ES exp.intro should say dólar, not peso`);
    assert.match(esCheck.importIntro, /teléfono.*código único automáticamente/, `${name}: ES cust.importIntro should have accents`);
    assert.equal(esCheck.helpX, "Cerrar", `${name}: ES #oc-help-x aria-label should be Cerrar`);
    assert.equal(esCheck.logoTitle, "Ir a Hoy", `${name}: ES brandLogo title should be Ir a Hoy`);

    await page.click("#oc-help-btn");
    await page.waitForSelector("#oc-help-modal.abierto #oc-help-body", { timeout: 5000 });
    const helpEs = await page.locator("#oc-help-body").textContent();
    assert.ok(!/sol\/luna/i.test(helpEs), `${name}: ES help should not mention removed sol/luna toggle`);
    assert.match(helpEs, /Registrar pago/, `${name}: ES help should say Registrar pago`);
    await page.click("#oc-help-x");

    // #33: Advanced rail aria-current="location"
    await page.click('nav button[data-vista="avanzado"]');
    await page.waitForSelector('#oc-riel-nav [data-riel-go][aria-current="location"]', { timeout: 8000 });

    // Part B: Dashboard loads cleanly with 0 pageerrors + CSS computed checks
    const dPage = await ctx.newPage();
    const dErrors = [];
    dPage.on("pageerror", (e) => dErrors.push(e.message));
    await dPage.goto(`${base}/dashboard.html`, { waitUntil: "domcontentloaded" });
    await dPage.waitForSelector("#puerta #entrar", { timeout: 10000 });
    const dashStyles = await dPage.evaluate(() => {
      const polCard = document.querySelector("#pol .card");
      const refreshBtn = document.getElementById("refrescar-tablero");
      const csPol = polCard ? getComputedStyle(polCard) : null;
      return {
        supportsOverscroll: typeof CSS !== "undefined" && CSS.supports("overscroll-behavior", "contain"),
        overscroll: csPol ? (csPol.overscrollBehaviorY || csPol.overscrollBehavior || csPol.getPropertyValue("overscroll-behavior-y")) : "",
        touchAction: refreshBtn ? getComputedStyle(refreshBtn).touchAction : "",
      };
    });
    if (dashStyles.supportsOverscroll) {
      assert.equal(dashStyles.overscroll, "contain", `${name}: dashboard #pol .card should have overscroll-behavior:contain`);
    }
    assert.equal(dashStyles.touchAction, "manipulation", `${name}: dashboard buttons should have touch-action:manipulation`);

    assert.equal(pageErrors.length, 0, `${name} app pageerrors: ${pageErrors.join("; ")}`);
    assert.equal(dErrors.length, 0, `${name} dashboard pageerrors: ${dErrors.join("; ")}`);
    console.log(`[PASS] Tanda 3 (${name}): 320px UI2.0 zero-overflow/flow-root, #eod-msg contrast, EN/ES i18n & Help cleanup, Nav+Rail aria-current, Dashboard CSS/contracts — 0 pageerrors`);
  } finally {
    await browser.close();
  }
}

(async () => {
  verifyStaticContracts();
  const { srv, base } = await startServer();
  try {
    await runForEngine("Chromium", chromium, base);
    await runForEngine("WebKit", webkit, base);
  } finally {
    srv.close();
  }
})().catch((err) => { console.error(err); process.exit(1); });
