import test from 'node:test';
import assert from 'node:assert/strict';
import {signInLinkFailure,removeSignInError} from '../src/scripts/halo-signin-recovery.mjs';
test('expired email retains only a valid invitation ticket, never provider text or tokens',()=>{
 const ticket='T'.repeat(43);
 const result=signInLinkFailure('#error=access_denied&error_code=otp_expired&error_description=PRIVATE&access_token=SECRET&acceptance='+ticket);
 assert.deepEqual(result,{invitationTicket:ticket});
 assert.equal(JSON.stringify(result).includes('SECRET'),false);
 assert.equal(JSON.stringify(result).includes('PRIVATE'),false);
 assert.deepEqual(signInLinkFailure('#error=access_denied&acceptance=https://evil.test/'),{invitationTicket:null});
 assert.equal(signInLinkFailure('#access_token=synthetic'),null);
});
test('remove error descriptions without discarding explicit invitation continuation',()=>{
 const ticket='T'.repeat(43);
 assert.equal(removeSignInError('https://thehalomethod.co/?error_description=PRIVATE#error=access_denied&error_code=otp_expired&acceptance='+ticket),'/#acceptance='+ticket);
});
