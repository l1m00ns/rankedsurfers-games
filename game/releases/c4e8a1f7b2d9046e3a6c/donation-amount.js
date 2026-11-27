export function donationDollars(cents) {
  return (cents / 100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2});
}
export function checkoutAmount(value, limits) {
  if (!Number.isSafeInteger(limits?.minimumCents) || !(limits.maximumCents === null || Number.isSafeInteger(limits.maximumCents)))
    return {error:'Payment limits are unavailable. Refresh and try again.'};
  const text=String(value).trim();
  if (/^\d+\.\d{3,}$/.test(text)) return {error:'Use no more than 2 decimal places—for example, $3.99 or $4.00.'};
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return {error:'Enter a dollar amount, such as $3 or $3.99.'};
  const [whole, fraction='']=text.split('.');
  const cents=Number(whole+fraction.padEnd(2,'0'));
  if (limits.maximumCents!==null && cents>limits.maximumCents)
    return {error:limits.donationMethod==='paypal'
      ?'PayPal donations go up to '+donationDollars(limits.maximumCents)+'. Try a smaller amount, a card, or crypto.'
      :'Card donations go up to '+donationDollars(limits.maximumCents)+'. Try a smaller amount or pay with crypto.'};
  if (!Number.isSafeInteger(cents)) return {error:'Amount exceeds supported numeric precision'};
  if (cents<limits.minimumCents) return {error:'The minimum donation is $'+(limits.minimumCents/100).toFixed(2)+'.'};
  return {amountCents:cents};
}
