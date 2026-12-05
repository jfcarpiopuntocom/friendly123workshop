'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'bb11ca8f84d0064fa8ecea957c9430f37bc45d98');
function edit(rel,changes){
 const p=path.join(root,rel);let s=fs.readFileSync(p,'utf8');
 for(const [a,b] of changes){assert.equal(s.split(a).length,2,'anchor drift '+rel+': '+a);s=s.replace(a,b);}
 fs.writeFileSync(p,s);
}
edit('src/port2-typed-ops-client.mjs',[
 [`  if (status === 401 || status === 403) {
    return outcome({
      committed: false,
      stage: 'auth-denied',
      fallbackLegacy: true,
      retryable: false,
      status
    });
  }`,`  if (status === 401 || status === 403) {
    // A browser/network retry can consume the one-use ticket after a committed
    // first POST whose response was lost. A rejection cannot disprove that commit.
    return outcome({
      committed: false,
      stage: 'auth-denied-post-send',
      fallbackLegacy: false,
      reconcileRequired: true,
      retryTarget: 'same-do-only',
      retryable: false,
      status
    });
  }`]
]);
edit('src/port2-typed-ops-reconciler.mjs',[
 [`    if (lockedBefore && !needsSameDo && res.fallbackLegacy === true) {
      clearTimer(opId);
      existingEntry.sameDoLocked = true;
      existingEntry.state = 'paused-auth-required';
      existingEntry.updatedAt = now();
      try { await persist(existingEntry); }`,`    if ((lockedBefore && !needsSameDo && res.fallbackLegacy === true) ||
        res.stage === 'auth-denied-post-send') {
      clearTimer(opId);
      prepared.sameDoLocked = true;
      prepared.state = 'paused-auth-required';
      prepared.updatedAt = now();
      try { await persist(prepared); }`]
]);
// Deliberate contract change ONLY for post-send 401/403; pre-send auth tests unchanged.
edit('test/p0-c15-typed-ops-client.test.cjs',[
 ["C15 HTTP 401/403 stops retrying ticket issuer while preserving legacy fallback","C15 post-send HTTP 401/403 preserves same-authority custody without automatic retry"],
 [`    assert.equal(res.stage, 'auth-denied');
    assert.equal(res.retryable, false);
    assert.equal(res.fallbackLegacy, true);`,`    assert.equal(res.stage, 'auth-denied-post-send');
    assert.equal(res.retryable, false);
    assert.equal(res.fallbackLegacy, false);
    assert.equal(res.reconcileRequired, true);
    assert.equal(res.retryTarget, 'same-do-only');`]
]);
console.log('Applied scoped candidate to isolated checkout; no deployed bundle changed.');
