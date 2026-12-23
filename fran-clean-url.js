/* Old links (emails, Stripe, QuickBooks, Gusto, sign-in, connectors) still open /page.html.
   Show the clean address instead, keeping the query and hash. No reload, so sign-in and
   payment returns are untouched. Pages whose sign-in depends on their own address
   (partner.html, fran-connect.html) must not load this. */
(function(){'use strict';try{
 if(!/^(www\.)?franwallet\.com$/.test(location.hostname)&&!window.FRAN_CLEAN_URL_TEST)return;
 var clean=location.pathname.replace(/\/index\.html$/,'/').replace(/\.html$/,'');
 if(clean!==location.pathname)history.replaceState(history.state,'',clean+location.search+location.hash);
}catch(_){}})();
