'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function transform(s){
 const old='else{assert.match(text,/Conflicting receipts:/);assert.match(text,/\\$10\\.00 \\/ \\$20\\.00|\\$20\\.00 \\/ \\$10\\.00/);assert.match(text,/\\$40\\.00/);}';
 const next=`else{
      const line=text.split('\\n').find(x=>x.startsWith('Conflicting receipts:'));
      assert.ok(line,'explicit conflict heading');
      const rows=line.slice('Conflicting receipts:'.length).trim().split(' / ');
      assert.equal(rows.length,2,'both conflicting receipts are shown exactly once');
      const amounts=rows.map(r=>{const m=r.match(/^\\$([0-9]+\\.[0-9]{2})(?: · .+)?$/);assert.ok(m,'receipt amount at start: '+r);return m[1];}).sort();
      assert.deepEqual(amounts,['10.00','20.00']);
      assert.match(text,/\\$40\\.00/);
    }`;
 assert.equal(s.split(old).length,2,'exact obsolete matcher');
 return s.replace(old,next);
}
module.exports={transform};
if(require.main===module){
 const f=path.join(process.env.PRODUCT_DIR,'test/dashboard-money-conflicts.test.js');
 fs.writeFileSync(f,transform(fs.readFileSync(f,'utf8')));
}
