/* Where Google, Slack and Granola send someone back after they allow access. Public anon key only.
   The first script on the page already took the one-time code out of the address. */
(async () => {
 const status = document.getElementById('status'), back = document.getElementById('back'), r = window.DESK_RETURN;window.DESK_RETURN = null;
 const stop = (text) => {status.textContent = text;back.hidden = false;};
 if (r.error) return stop('Not connected. Nothing was changed.');
 if (!r.code || !r.state) return stop('There is nothing to finish here.');
 const client = supabase.createClient('https://nlshvthmcnwuygaeague.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sc2h2dGhtY253dXlnYWVhZ3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkxMjM4NTksImV4cCI6MjA5NDY5OTg1OX0.fOTXhlZWtl8MOtC7kJnc8JI8TEvBm2J518mDXKkPGyA'), {data:{user}} = await client.auth.getUser();
 if (!user) return stop('You are signed out of FranWallet in this browser. Sign in, then connect again.');
 const {data, error} = await client.functions.invoke('my-desk', {body:{action:'finish', code:r.code, state:r.state}});
 let code = data?.error;if (error) {try {code = (await error.context.json()).error;} catch {code = 'UNKNOWN';}}
 if (!code) return location.replace(data?.connected === 'inbox' && !data.connections ? '/wallet?email=1' : '/wallet?today=1');
 stop({SIGN_IN_EXPIRED:'That sign-in timed out or was already used. Go back and connect again.', WRONG_MAILBOX:'That was a different Google account, so nothing was connected. Open Email in FranWallet and choose the shared address on the Google screen.', SHARED_LOGIN:'More than one person uses this FranWallet sign-in, so a personal account can’t be connected here.', NOTHING_ALLOWED:'Nothing was allowed on that screen, so the account was not connected.'}[code] || 'The account could not be connected. Go back and try again.');
})();
