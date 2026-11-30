'use strict';
const fs=require('node:fs'),path=require('node:path');
const ops=[...require('./v939-ops.json'),...require('./v939-F28-ops.json'),...require('./v939-read-fixture-ops.json'),...require('./v939-F17-count-ops.json'),...require('./v939-F27-receipt-ops.json'),...require('./v939-F12-payout-ops.json'),...require('./v939-F12-monthly-ops.json'),...require('./v939-F12-tuple-ops.json'),...require('./v939-H04-sale-history-ops.json'),...require('./v939-ledger-index-ops.json'),...require('./v939-beneficiary-partition-ops.json'),...require('./v939-dashboard-pin-fixture-ops.json')];
const root=process.argv[2];if(!root)throw Error('product checkout required');
const files={};for(const {path:p,old,next} of ops){const full=path.join(root,p);const s=files[p]??fs.readFileSync(full,'utf8');if(s.split(old).length!==2)throw Error('nonunique '+p+' '+old.slice(0,100));files[p]=s.replace(old,next);}
for(const [p,s] of Object.entries(files))fs.writeFileSync(path.join(root,p),s);
