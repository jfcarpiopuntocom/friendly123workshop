import currency from 'currency.js';
import canonicalize from 'canonicalize';
import * as v from 'valibot';
import {v7,validate,version} from 'uuid';
const cents=v.pipe(v.number(),v.integer(),v.minValue(1),v.maxValue(Number.MAX_SAFE_INTEGER));
const line=v.strictObject({cargoKey:v.pipe(v.string(),v.minLength(1)),amountCents:cents});
const lines=v.pipe(v.array(line),v.minLength(1),v.check(xs=>new Set(xs.map(x=>x.cargoKey)).size===xs.length));
export function allocationSignature(xs){
 const rows=v.parse(lines,xs).map(x=>[x.cargoKey,x.amountCents]);
 rows.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 return canonicalize(rows);
}
export function installments(total,n){
 v.parse(cents,total);v.parse(v.pipe(v.number(),v.integer(),v.minValue(1),v.maxValue(360)),n);
 if(n>total)throw new RangeError('zero installment');
 const base=Math.floor(total/n),result=Array(n-1).fill(base);result.push(total-base*(n-1));
 const checked=result.reduce((a,b)=>a.add(currency(b,{fromCents:true})),currency(0)).intValue;
 if(checked!==total)throw Error('money conservation');
 return result;
}
export function paymentAmount(monto,amountCents){
 v.parse(cents,amountCents);if(typeof monto!=='number'||!Number.isFinite(monto)||monto!==amountCents/100||currency(monto).intValue!==amountCents)throw Error('amount mismatch');
 return amountCents;
}
export function newOpId(){const id=v7();if(!validate(id)||version(id)!==7)throw Error('invalid v7');return id;}
// No implicit FIFO, clipping, sale mutation or historical repair.
