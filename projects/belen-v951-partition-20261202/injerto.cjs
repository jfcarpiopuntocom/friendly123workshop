'use strict';
function amend(s){const a='      const k = String(pid || "__unassigned__");';if(s.split(a).length!==2)throw Error('unexpected payout ledger source');return s.replace(a,'      const k = pid;');}
module.exports={amend};
if(require.main===module){const fs=require('node:fs'),f=process.argv[2];if(!f)throw Error('path required');fs.writeFileSync(f,amend(fs.readFileSync(f,'utf8')));}
