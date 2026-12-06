import {parsePhoneNumberFromString} from 'libphonenumber-js/core';
import metadata from 'libphonenumber-js/metadata.min.json' with {type:'json'};
import DOMPurify from 'dompurify';
export function whatsappLink(input,country,message){
 if(typeof input!=='string'||typeof message!=='string')throw Error('invalid contact');
 const p=parsePhoneNumberFromString(input,{defaultCountry:country,extract:false},metadata);
 if(!p||!p.isValid()||p.ext)throw Error('invalid phone');
 return 'https://wa.me/'+p.number.slice(1)+'?text='+encodeURIComponent(message);
}
export function printSafe(html){
 if(typeof html!=='string')throw Error('invalid markup');
 return DOMPurify.sanitize(html,{ALLOWED_TAGS:['p','b','strong','em','table','thead','tbody','tr','th','td','br'],ALLOWED_ATTR:[],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false});
}
// Pure local link construction only. Never send or navigate automatically.
