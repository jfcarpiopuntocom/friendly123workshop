import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
dayjs.extend(utc);dayjs.extend(timezone);
export function businessDate(timestamp,zone='America/Guayaquil'){
 if(!Number.isFinite(timestamp))throw Error('invalid timestamp');
 return dayjs(timestamp).tz(zone).format('YYYY-MM-DD');
}
function dateLabel(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('invalid date label');
 const d=dayjs.utc(value);
 if(!d.isValid()||d.format('YYYY-MM-DD')!==value)throw Error('invalid date label');
 return d;
}
export function aging(due,today){
 if(due==null)return {state:'unknown',days:null,band:null};
 const days=dateLabel(today).diff(dateLabel(due),'day');
 if(days<0)return {state:'future',days,band:null};
 if(days===0)return {state:'today',days,band:'0-15'};
 return {state:'overdue',days,band:days<=15?'0-15':days<=30?'16-30':days<=60?'31-60':'61+'};
}
// Interpret the overlapping Blueprint label "60+" as strictly over 60;
// calendar date labels do not represent an elapsed 24-hour duration.
