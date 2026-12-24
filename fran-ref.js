/* Referral codes on public pages. A link such as /franchise-entity-setup/?ref=company-formed keeps its code in
   fran_ref, the key the wallet reads when an account is created (members.referred_by). Only short letter, digit,
   dash and underscore codes are kept, and the latest code wins, as on the home, start and wallet pages. */
(function(){try{var r=(new URLSearchParams(location.search).get('ref')||'').trim().toLowerCase();
 if(/^[a-z0-9_-]{1,40}$/.test(r))localStorage.setItem('fran_ref',r);}catch(e){}})();
