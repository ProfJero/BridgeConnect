import { describe, expect, it } from "vitest";

import { b64urlDecode, b64urlEncode, encryptPayload, loadVapid, vapidAuthorization } from "@/lib/push/web-push";

const enc = new TextEncoder();
const buf = (u: Uint8Array) => u as unknown as BufferSource;

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey("raw", buf(ikm), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: buf(salt), info: buf(info) }, key, length * 8));
}

/** Receiver side of RFC 8291, used to prove the sender's output decrypts correctly. */
async function decrypt(body: Uint8Array, ua: CryptoKeyPair, uaPublic: Uint8Array, authSecret: Uint8Array) {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey("raw", buf(asPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
  const keyInfo = new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(authSecret, secret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", buf(cek), "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(nonce) }, key, buf(ciphertext)));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe("web push", () => {
  it("base64url round-trips", () => {
    const bytes = crypto.getRandomValues(new Uint8Array(33));
    expect(b64urlDecode(b64urlEncode(bytes))).toEqual(bytes);
  });

  it("encrypts a payload the browser can decrypt (RFC 8291)", async () => {
    const ua = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const uaPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey));
    const authSecret = crypto.getRandomValues(new Uint8Array(16));
    const message = JSON.stringify({ title: "Order ready", body: "Your order #12 is ready", url: "/orders" });
    const body = await encryptPayload({ endpoint: "https://push.example.com/x", p256dh: b64urlEncode(uaPublic), auth: b64urlEncode(authSecret) }, enc.encode(message));
    expect(new DataView(body.buffer).getUint32(16)).toBe(4096);
    expect(await decrypt(body, ua, uaPublic, authSecret)).toBe(message);
  });

  it("signs a verifiable VAPID token for the push service origin", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const vapid = await loadVapid(JSON.stringify(jwk), "mailto:test@example.com");
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", vapid, 1_800_000_000);
    const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/)!;
    const [h, c, sig] = token.split(".");
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(c)))).toMatchObject({ aud: "https://fcm.googleapis.com", sub: "mailto:test@example.com", exp: 1_800_043_200 });
    expect(b64urlDecode(k)).toHaveLength(65);
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pair.publicKey, buf(b64urlDecode(sig)), buf(enc.encode(`${h}.${c}`)));
    expect(ok).toBe(true);
  });
});
