                                                                           
export async function mountWallets({paypal,config,amount,createOrder,capture,start,cancel,uncertain,loadScript,containers,win=window}){
  const tasks=[];
  if(config.googlePay)tasks.push((async()=>{
    const wallet=paypal.Googlepay(),settings=await wallet.config();
    if(settings.isEligible===false||!settings.allowedPaymentMethods?.length)return false;
    await loadScript('https://pay.google.com/gp/p/js/pay.js');
    const client=new win.google.payments.api.PaymentsClient({environment:config.environment==='sandbox'?'TEST':'PRODUCTION',paymentDataCallbacks:{onPaymentAuthorized:async data=>{
      try{
        const order=await createOrder();
        const confirmed=await wallet.confirmOrder({orderId:order.paypalId,paymentMethodData:data.paymentMethodData});
        if(confirmed.status==='PAYER_ACTION_REQUIRED')await wallet.initiatePayerAction({orderId:order.paypalId});
        else if(confirmed.status!=='APPROVED')throw Error('Wallet approval is incomplete.');
        await capture(order.paypalId);
        return {transactionState:'SUCCESS'};
      }catch{uncertain();return {transactionState:'ERROR',error:{intent:'PAYMENT_AUTHORIZATION',reason:'OTHER_ERROR',message:'Unable to confirm payment. Close this sheet and check payment status before trying again.'}};}
    }}});
    const ready=await client.isReadyToPay({apiVersion:2,apiVersionMinor:0,allowedPaymentMethods:settings.allowedPaymentMethods});
    if(!ready.result)return false;
    const button=client.createButton({buttonColor:'black',buttonType:'pay',buttonSizeMode:'fill',allowedPaymentMethods:settings.allowedPaymentMethods,onClick:()=>{
      if(!start())return;
      client.loadPaymentData({apiVersion:2,apiVersionMinor:0,allowedPaymentMethods:settings.allowedPaymentMethods,merchantInfo:settings.merchantInfo,transactionInfo:{countryCode:settings.countryCode||'US',currencyCode:'USD',totalPriceStatus:'FINAL',totalPrice:amount(),totalPriceLabel:'Support Reverse Surfers'},callbackIntents:['PAYMENT_AUTHORIZATION']}).catch(error=>{if(error.statusCode==='CANCELED')cancel();else uncertain();});
    }});
    containers.google.append(button);containers.google.hidden=false;return true;
  })());
  if(config.applePay)tasks.push((async()=>{
    if(!win.ApplePaySession?.canMakePayments()||!win.ApplePaySession.supportsVersion(4))return false;
    const wallet=paypal.Applepay(),settings=await wallet.config();if(!settings.isEligible)return false;
    await loadScript('https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js');
    const button=win.document.createElement('apple-pay-button');button.setAttribute('buttonstyle','black');button.setAttribute('type','support');button.setAttribute('locale','en-US');
    button.addEventListener('click',()=>{
      if(!start())return;
      let session;
      try{session=new win.ApplePaySession(4,{countryCode:settings.countryCode,merchantCapabilities:settings.merchantCapabilities,supportedNetworks:settings.supportedNetworks,currencyCode:'USD',requiredBillingContactFields:['postalAddress'],total:{label:'Reverse Surfers',type:'final',amount:amount()}});}catch{cancel();return;}
      session.onvalidatemerchant=async event=>{try{const result=await wallet.validateMerchant({validationUrl:event.validationURL,displayName:'Reverse Surfers'});session.completeMerchantValidation(result.merchantSession);}catch{session.abort();cancel();}};
      session.oncancel=cancel;
      session.onpaymentauthorized=async event=>{
        try{const order=await createOrder();const result=await wallet.confirmOrder({orderId:order.paypalId,token:event.payment.token,billingContact:event.payment.billingContact});if(result.status&&result.status!=='APPROVED')throw Error('Wallet approval is incomplete.');await capture(order.paypalId);session.completePayment(win.ApplePaySession.STATUS_SUCCESS);}
        catch{session.completePayment(win.ApplePaySession.STATUS_FAILURE);uncertain();}
      };
      session.begin();
    });
    containers.apple.append(button);containers.apple.hidden=false;return true;
  })());
  return Promise.allSettled(tasks);
}
