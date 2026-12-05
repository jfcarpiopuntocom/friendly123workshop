'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const product=path.resolve(process.env.PRODUCT_DIR),order=path.resolve(process.env.ORDER_DIR),custody=path.resolve(process.env.CUSTODY_DIR);
const git=(root,...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const head='29ada2ab755befea16191ae529b339860eb6803c';
assert.equal(git(product,'rev-parse','HEAD'),head);
assert.equal(git(order,'rev-parse','HEAD'),'d1d3e33a1a9e55d700f5c2f6df52e2bd61e24c12');
assert.equal(git(custody,'rev-parse','HEAD'),'2ec3cb99f08f0c2ca8576a03a8bd00aa975cce5c');
assert.equal(git(product,'status','--porcelain'),'');
for(const [file,blob] of Object.entries({
 'src/port2-typed-ops-client.mjs':'f122190eb670c25ebfa08247deeb96b17f5592b1',
 'src/port2-typed-ops-reconciler.mjs':'4fff91f713818c2983828b542886cc96b2b0ae90',
 'test/p0-c15-typed-ops-client.test.cjs':'9a1f8f1f80b2c48a31869d7af5bb14809b335e86'
}))assert.equal(git(product,'rev-parse','HEAD:'+file),blob);
execFileSync(process.execPath,[path.join(order,'projects/fiado-id-order-integrated-v965-20261204/apply.cjs')],{stdio:'inherit',env:process.env});
const script=fs.readFileSync(path.join(custody,'projects/fiado-failback-http-native-v964-20261205/apply-post-send-auth.cjs'),'utf8');
const old='bb11ca8f84d0064fa8ecea957c9430f37bc45d98';
assert.equal(script.split(old).length,2);
execFileSync(process.execPath,['-e',script.replace(old,head)],{stdio:'inherit',env:process.env});
console.log('Both exact grafts applied to isolated v965 tree; only SHA guard adapted after blob equality checks.');
