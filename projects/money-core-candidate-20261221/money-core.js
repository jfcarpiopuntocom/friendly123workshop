/* friendly-123 workshop candidate: unified pure money core (2026-12-21).
   Backed by dinero.js v2.0.2 (bigint UMD build, 5,204 B gzipped).
   Pure module: no DOM, no storage, no network, no clock reads.
   Does NOT modify historical facts; intended for NEW operations with explicit
   engine tag `moneyEngine: "dinero-2.0.2-bigint-half-up"`. */
(function (root, factory) {
  const dineroMod = (typeof require === "function")
    ? (function () { try { return require("./vendor/dinero-bigint.production.js"); } catch (_) { return null; } })()
    : (root && root.dinero);
  const api = factory(dineroMod);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.OCMoneyCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (D) {
  "use strict";

  const ENGINE = "dinero-2.0.2-bigint-half-up";
  if (!D || typeof D.dinero !== "function" || !D.USD) {
    throw new Error("OCMoneyCore requires dinero.js v2.0.2 bigint bundle.");
  }

  const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
  const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);

  /* Parse a finite number, bigint, or decimal string into exact { int: BigInt, scale: number }.
     Accepts scientific notation (e.g. "1e-7", "1.2e+3") without float NaN traps. */
  function parseDecimal(value) {
    if (typeof value === "bigint") return { int: value, scale: 0 };
    let str;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) throw new RangeError("Non-finite monetary value: " + value);
      str = Object.is(value, -0) ? "0" : value.toString();
    } else if (typeof value === "string") {
      str = value.trim();
    } else {
      throw new TypeError("Invalid monetary value type: " + typeof value);
    }
    if (!str) throw new TypeError("Empty monetary value");
    const m = /^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(str);
    if (!m) throw new RangeError("Malformed decimal monetary string: " + str);
    const sign = m[1] === "-" ? -1n : 1n;
    const intPart = m[2];
    const fracPart = m[3] || "";
    const exp = m[4] ? Number(m[4]) : 0;
    const digits = BigInt(intPart + fracPart);
    const netScale = fracPart.length - exp;
    if (netScale >= 0) return { int: sign * digits, scale: netScale };
    return { int: sign * digits * (10n ** BigInt(-netScale)), scale: 0 };
  }

  /* Create a USD dinero.js (bigint) instance at target scale (default 2n = cents)
     using symmetric commercial half-away-from-zero rounding (so reversals match sales). */
  function toDinero(value, targetScale = 2n) {
    const { int, scale } = parseDecimal(value);
    const bigScale = BigInt(scale);
    const bigTarget = BigInt(targetScale);
    const raw = D.dinero({ amount: int, currency: D.USD, scale: bigScale });
    if (bigScale === bigTarget) return raw;
    if (bigScale < bigTarget) return D.transformScale(raw, bigTarget);
    return D.transformScale(raw, bigTarget, D.halfAwayFromZero);
  }

  function toCentsBig(value) {
    return D.toSnapshot(toDinero(value, 2n)).amount;
  }

  function toCents(value) {
    const c = toCentsBig(value);
    if (c > MAX_SAFE || c < MIN_SAFE) {
      throw new RangeError("Amount exceeds JS safe integer cents range: " + c.toString());
    }
    return Number(c);
  }

  function mulHalfUpCentsBig(value, factor) {
    const a = parseDecimal(value);
    const b = parseDecimal(factor);
    const raw = D.dinero({ amount: a.int * b.int, currency: D.USD, scale: BigInt(a.scale + b.scale) });
    return D.toSnapshot(D.transformScale(raw, 2n, D.halfAwayFromZero)).amount;
  }

  function mulHalfUpCents(value, factor) {
    const c = mulHalfUpCentsBig(value, factor);
    if (c > MAX_SAFE || c < MIN_SAFE) {
      throw new RangeError("Multiplied amount exceeds JS safe integer cents range: " + c.toString());
    }
    return Number(c);
  }

  /* Exact sum-preserving allocation over integer cents (positive OR negative). */
  function allocateCentsBig(totalCents, ratios) {
    if (!Array.isArray(ratios) || !ratios.length) throw new TypeError("ratios must be a non-empty array");
    const bigTotal = typeof totalCents === "bigint" ? totalCents : BigInt(Math.trunc(Number(totalCents)));
    const bigRatios = ratios.map((r) => BigInt(r));
    const d = D.dinero({ amount: bigTotal, currency: D.USD, scale: 2n });
    return D.allocate(d, bigRatios).map((part) => D.toSnapshot(part).amount);
  }

  function allocateCents(totalCents, ratios) {
    return allocateCentsBig(totalCents, ratios).map((c) => {
      if (c > MAX_SAFE || c < MIN_SAFE) {
        throw new RangeError("Allocated part exceeds JS safe integer cents range: " + c.toString());
      }
      return Number(c);
    });
  }

  /* RFC 8785-aligned canonical JSON serializer.
     Fixes payout-ledger.js stableJSON() which emitted invalid JSON for undefined
     object properties ({"b":undefined}) and undefined array elements ([1,,3]). */
  function canonicalJson(value) {
    if (value === null || typeof value === "boolean") return JSON.stringify(value);
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return "null";
      return Object.is(value, -0) ? "0" : JSON.stringify(value);
    }
    if (typeof value === "bigint") return JSON.stringify(value.toString());
    if (typeof value === "string") return JSON.stringify(value);
    if (Array.isArray(value)) {
      const items = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        const el = value[i];
        items[i] = (el === undefined || typeof el === "function" || typeof el === "symbol")
          ? "null"
          : canonicalJson(el);
      }
      return "[" + items.join(",") + "]";
    }
    if (typeof value === "object") {
      if (typeof value.toJSON === "function") return canonicalJson(value.toJSON());
      const keys = Object.keys(value).sort();
      const parts = [];
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i], v = value[k];
        if (v === undefined || typeof v === "function" || typeof v === "symbol") continue;
        parts.push(JSON.stringify(k) + ":" + canonicalJson(v));
      }
      return "{" + parts.join(",") + "}";
    }
    return "null";
  }

  /* Display-only currency formatter (never use for arithmetic). */
  function formatUSD(cents, locale) {
    const n = typeof cents === "bigint" ? Number(cents) / 100 : Number(cents || 0) / 100;
    return new Intl.NumberFormat(locale || "es-EC", { style: "currency", currency: "USD" }).format(n);
  }

  return Object.freeze({
    ENGINE,
    parseDecimal,
    toDinero,
    toCentsBig,
    toCents,
    mulHalfUpCentsBig,
    mulHalfUpCents,
    allocateCentsBig,
    allocateCents,
    canonicalJson,
    formatUSD,
  });
});
