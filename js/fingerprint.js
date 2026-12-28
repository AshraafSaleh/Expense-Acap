/**
 * The phone's fingerprint reader, through WebAuthn. Android checks the finger and tells the app only
 * yes or no. There is no server to prove it to, so the answer itself is what opens the app.
 */
import { log } from './log.js';

const TIMEOUT_MS = 60_000;
const USER_VERIFIED = 0b100;
const FLAGS_BYTE = 32; // Comes after the 32-byte hash of the site's name.

const randomBytes = (count) => crypto.getRandomValues(new Uint8Array(count));

export async function hasFingerprintReader() {
  return (await globalThis.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()) ?? false;
}

/** Links this app to the phone's reader, and returns the id to ask for later. Call it from a tap. */
export async function linkFingerprint() {
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { id: location.hostname, name: 'Duit bulan' },
      user: { id: randomBytes(16), name: 'Duit bulan', displayName: 'Duit bulan' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: {
        authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required',
      },
      timeout: TIMEOUT_MS,
    },
  });
  return new Uint8Array(credential.rawId);
}

/** Resolves to true only when the phone confirmed its owner. A refusal or a cancel is false. */
export async function checkFingerprint(credentialId, signal) {
  try {
    const { response } = await navigator.credentials.get({
      signal,
      publicKey: {
        challenge: randomBytes(32),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: credentialId, transports: ['internal'] }],
        userVerification: 'required',
        timeout: TIMEOUT_MS,
      },
    });
    const flags = new Uint8Array(response.authenticatorData)[FLAGS_BYTE];
    return (flags & USER_VERIFIED) !== 0;
  } catch (error) {
    if (!signal.aborted) log.warn('fingerprint_refused', { code: error?.name });
    return false;
  }
}
