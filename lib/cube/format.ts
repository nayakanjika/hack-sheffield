// Node run format. A node is a contiguous run of cubes, 8 plain bytes each (masked before writing):
//   header    [0] 0xC0 | deleted << 1 | isFile, [1..2] parent ID, [3..4] data cube count, [5..7] data length
//   status    files only: [0] read | archived << 1, [1..7] to-dos done (bit i = to-do i)
//   data      folder: name (UTF-8, always 4 cubes = 32 bytes); root: key check (1 cube);
//             file: iv(12) || AES-GCM(deflate(JSON record))
//   checksum  SHA-256(data, unpadded)[0..8]
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { LetterRecord } from "../types";
import type { FileStatus, Role } from "./types";

export const MAGIC = 0xc0;
export const NAME_CUBES = 4;
export const NAME_BYTES = NAME_CUBES * 8;
export const MAX_POSITION = 0xffff; // parent IDs are u16
export const MAX_TODOS = 56;

export interface Header {
  kind: "folder" | "file";
  deleted: boolean;
  parentId: number;
  dataCount: number;
  dataLength: number;
}

export function encodeHeader(h: Header): Uint8Array {
  if (h.parentId < 0 || h.parentId > MAX_POSITION) throw new RangeError("Parent ID out of range");
  if (h.dataCount > 0xffff || h.dataLength > 0xffffff) throw new RangeError("Node too big");
  const b = new Uint8Array(8);
  b[0] = MAGIC | (h.deleted ? 2 : 0) | (h.kind === "file" ? 1 : 0);
  b[1] = h.parentId >> 8;
  b[2] = h.parentId & 0xff;
  b[3] = h.dataCount >> 8;
  b[4] = h.dataCount & 0xff;
  b[5] = h.dataLength >> 16;
  b[6] = (h.dataLength >> 8) & 0xff;
  b[7] = h.dataLength & 0xff;
  return b;
}

/** Null if the bytes aren't a header (wrong key, or not a header cube). */
export function decodeHeader(b: Uint8Array): Header | null {
  if ((b[0] & 0xfc) !== MAGIC) return null;
  const h: Header = {
    kind: b[0] & 1 ? "file" : "folder",
    deleted: (b[0] & 2) !== 0,
    parentId: (b[1] << 8) | b[2],
    dataCount: (b[3] << 8) | b[4],
    dataLength: (b[5] << 16) | (b[6] << 8) | b[7],
  };
  if (h.dataLength > h.dataCount * 8) return null;
  // A file's data fills exactly dataCount cubes; folder names are padded to NAME_CUBES.
  if (h.kind === "file" && h.dataCount !== Math.ceil(h.dataLength / 8)) return null;
  return h;
}

export function encodeStatus(s: FileStatus): Uint8Array {
  if (s.todosDone.length > MAX_TODOS) throw new RangeError(`At most ${MAX_TODOS} to-dos`);
  const b = new Uint8Array(8);
  b[0] = (s.read ? 1 : 0) | (s.archived ? 2 : 0);
  s.todosDone.forEach((done, i) => {
    if (done) b[1 + (i >> 3)] |= 1 << (i & 7);
  });
  return b;
}

export function decodeStatus(b: Uint8Array, todoCount: number): FileStatus {
  return {
    read: (b[0] & 1) !== 0,
    archived: (b[0] & 2) !== 0,
    todosDone: Array.from({ length: todoCount }, (_, i) => (b[1 + (i >> 3)] & (1 << (i & 7))) !== 0),
  };
}

/** Split into 8-byte cubes, zero-padded. */
export function toCubes(data: Uint8Array, count = Math.ceil(data.length / 8)): Uint8Array[] {
  if (data.length > count * 8) throw new RangeError("Data doesn't fit");
  const padded = new Uint8Array(count * 8);
  padded.set(data);
  return Array.from({ length: count }, (_, i) => padded.slice(i * 8, i * 8 + 8));
}

export function fromCubes(cubes: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(cubes.length * 8);
  cubes.forEach((c, i) => out.set(c, i * 8));
  return out.slice(0, length);
}

export async function checksum(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data))).slice(0, 8);
}

export function encodeName(name: string): Uint8Array {
  const bytes = new TextEncoder().encode(name.normalize("NFC"));
  if (bytes.length > NAME_BYTES) throw new RangeError(`Name too long: at most ${NAME_BYTES} bytes`);
  return bytes;
}

export function decodeName(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function pack(record: LetterRecord): Uint8Array<ArrayBuffer> {
  return deflateSync(strToU8(JSON.stringify(record)), { level: 9 });
}

/** Bytes encryptRecord will produce: iv (12) + deflated JSON + GCM tag (16). Same for any key. */
export function encryptedLength(record: LetterRecord): number {
  return 12 + pack(record).length + 16;
}

export async function encryptRecord(record: LetterRecord, encKey: CryptoKey): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const packed = pack(record);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, encKey, packed));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

export async function decryptRecord(data: Uint8Array, encKey: CryptoKey): Promise<LetterRecord> {
  const iv = data.slice(0, 12);
  const packed = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, encKey, data.slice(12));
  return JSON.parse(strFromU8(inflateSync(new Uint8Array(packed))));
}

/** Plain (unmasked) bytes for every cube of a node run, header first. */
export interface NodeRun {
  header: Header;
  cubes: { role: Role; bytes: Uint8Array }[];
}

export async function buildRun(
  kind: "folder" | "file",
  parentId: number,
  data: Uint8Array,
  dataCount: number,
  status?: FileStatus,
): Promise<NodeRun> {
  const header: Header = { kind, deleted: false, parentId, dataCount, dataLength: data.length };
  const cubes: NodeRun["cubes"] = [{ role: "header", bytes: encodeHeader(header) }];
  if (kind === "file") cubes.push({ role: "status", bytes: encodeStatus(status!) });
  for (const bytes of toCubes(data, dataCount)) cubes.push({ role: "data", bytes });
  cubes.push({ role: "checksum", bytes: await checksum(data) });
  return { header, cubes };
}

export function runLength(h: Header): number {
  return 1 + (h.kind === "file" ? 1 : 0) + h.dataCount + 1;
}
