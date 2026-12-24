import assert from 'node:assert/strict';
import { readGoogleReturn } from '../src/lib/googleSignIn';
import { notInTeamMessage } from '../src/api/admin';

// ---------- coming back from Google ----------

const site = 'https://team.example/';

// An ordinary visit: nothing to do, whatever screen the address names.
assert.deepEqual(readGoogleReturn(site), { signedIn: false, error: '', cleanUrl: null });
assert.deepEqual(readGoogleReturn(`${site}#schedule`), { signedIn: false, error: '', cleanUrl: null });

// Signed in: the address carries the session. It must be left alone for supabase-js to read.
assert.deepEqual(readGoogleReturn(`${site}#access_token=abc&refresh_token=r&expires_in=3600&token_type=bearer`), { signedIn: true, error: '', cleanUrl: null });

// Cancelled: say so, and clean the address so a reload doesn't say it again.
const cancelled = readGoogleReturn(`${site}?error=access_denied&error_description=denied#error=access_denied&error_description=denied`);
assert.deepEqual(cancelled, { signedIn: false, error: 'Google sign-in was cancelled.', cleanUrl: '/' });

// Anything else: a plain message, never the raw text from the address.
const failed = readGoogleReturn(`${site}#error=server_error&error_description=Call+this+number`);
assert.match(failed.error, /didn’t work/);
assert.doesNotMatch(failed.error, /number/);
assert.equal(failed.cleanUrl, '/');

// ---------- an account that isn't in a team ----------

assert.match(notInTeamMessage('sam@gmail.example'), /sam@gmail\.example/, 'names the email, so a wrong Google account is easy to spot');
assert.match(notInTeamMessage('sam@gmail.example'), /invited you with/);
assert.match(notInTeamMessage(undefined), /^This account/);

console.log('Google sign-in checks passed');
