// Box key -> derived keys. Everything comes from one 16-byte box key via HMAC-SHA256
// with distinct labels:
//   encKey  = HMAC(boxKey, "cubicle/v1/enc")          AES-GCM-256 key for letters
//   maskKey = HMAC(boxKey, "cubicle/v1/mask")         HMAC key for per-position masks
//   check   = HMAC(boxKey, "cubicle/v1/check")[0..8]  stored in the root's data cube
//   boxHash = HMAC(boxKey, "cubicle/v1/box")          the only identifier on Solana
//   mask(p) = HMAC(maskKey, "mask" || u32be(p))[0..8]
import { bytesToHex } from "./codec";

export const BOX_KEY_BYTES = 16;
const STORAGE_KEY = "cubicle.boxKey";

export interface BoxKeys {
  encKey: CryptoKey;
  check: Uint8Array;
  boxHash: Uint8Array;
  /** 8-byte keystream for one cube position (cached in memory only). */
  mask(position: number): Promise<Uint8Array>;
}

const enc = new TextEncoder();

async function hmac(key: Uint8Array | CryptoKey, data: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const k =
    key instanceof Uint8Array
      ? await crypto.subtle.importKey("raw", new Uint8Array(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
      : key;
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new Uint8Array(data)));
}

export async function deriveKeys(boxKey: Uint8Array): Promise<BoxKeys> {
  if (boxKey.length !== BOX_KEY_BYTES) throw new Error(`Box key must be ${BOX_KEY_BYTES} bytes`);
  const label = (s: string) => hmac(boxKey, enc.encode(`cubicle/v1/${s}`));

  const encKey = await crypto.subtle.importKey("raw", await label("enc"), "AES-GCM", false, ["encrypt", "decrypt"]);
  const maskKey = await crypto.subtle.importKey("raw", await label("mask"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const check = (await label("check")).slice(0, 8);
  const boxHash = await label("box");

  const masks = new Map<number, Promise<Uint8Array>>();
  function mask(position: number) {
    let m = masks.get(position);
    if (!m) {
      const msg = new Uint8Array(8);
      msg.set(enc.encode("mask"));
      new DataView(msg.buffer).setUint32(4, position);
      m = hmac(maskKey, msg).then((h) => h.slice(0, 8));
      masks.set(position, m);
    }
    return m;
  }

  return { encKey, check, boxHash, mask };
}

export function xor8(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(8);
  for (let i = 0; i < 8; i++) out[i] = a[i] ^ b[i];
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  if (!/^([0-9a-f]{2})*$/i.test(hex)) throw new Error("Bad hex");
  return Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** The key lives in localStorage (never in the cubes). Returns isNew = true the first time. */
export function loadOrCreateBoxKey(): { key: Uint8Array; isNew: boolean } {
  const s = storage();
  const saved = s?.getItem(STORAGE_KEY);
  if (saved && saved.length === BOX_KEY_BYTES * 2) return { key: hexToBytes(saved), isNew: false };
  const key = crypto.getRandomValues(new Uint8Array(BOX_KEY_BYTES));
  s?.setItem(STORAGE_KEY, bytesToHex(key));
  return { key, isNew: true };
}

export function saveBoxKey(key: Uint8Array) {
  storage()?.setItem(STORAGE_KEY, bytesToHex(key));
}
