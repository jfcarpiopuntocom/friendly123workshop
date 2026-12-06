let unlocked=false;
export function unlockFixture(){unlocked=true;}
function check(){if(!unlocked)throw Error('PIN fixture locked');}
export async function money(){check();return import('./money.mjs');}
export async function custody(){check();return import('./custody.mjs');}
export async function calendar(){check();return import('./calendar.mjs');}
export async function contactPrint(){check();return import('./contact-print.mjs');}
// This is NOT an authentication implementation: it is an isolated loading fixture.
