/**
 * Talks to ClamAV's scanning daemon (clamd) over TCP (D-062). A file is sent
 * with INSTREAM, in chunks, so it never touches the disk. Pure helpers are
 * exported for tests.
 */
import { connect } from "node:net";

export type ScanVerdict =
  | { kind: "CLEAN" }
  | { kind: "VIRUS"; signature: string }
  | { kind: "UNSCANNABLE"; signature: string }
  | { kind: "ERROR"; message: string };

/**
 * What clamd's reply means. Password-protected files and files too large or
 * deep to check fully are reported as heuristic findings; they are blocked as
 * unscannable (owner's choice), everything else found is a threat.
 */
export function readVerdict(reply: string): ScanVerdict {
  const text = reply.replace(/\0+$/, "").trim();
  if (text === "stream: OK") return { kind: "CLEAN" };
  const found = /^stream: (.+) FOUND$/.exec(text);
  if (found) {
    const signature = found[1];
    return /^Heuristics\.(Encrypted|Limits\.Exceeded)\b/.test(signature)
      ? { kind: "UNSCANNABLE", signature }
      : { kind: "VIRUS", signature };
  }
  return { kind: "ERROR", message: text || "No reply" };
}

/** One INSTREAM chunk: a 4-byte big-endian length, then the bytes. */
export function frame(chunk: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + chunk.length);
  new DataView(out.buffer).setUint32(0, chunk.length);
  out.set(chunk, 4);
  return out;
}

export type ClamdAddress = { host: string; port: number };

/** Sends one command and returns clamd's whole reply. */
function exchange(
  address: ClamdAddress,
  write: (send: (bytes: Uint8Array | string) => Promise<void>) => Promise<void>,
  timeoutMs: number,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(address);
    const parts: Buffer[] = [];
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve(Buffer.concat(parts).toString("utf8"));
    };
    socket.setTimeout(timeoutMs, () => finish(new Error("clamd timed out")));
    socket.on("data", (data) => parts.push(data));
    socket.on("end", () => finish());
    socket.on("close", () => finish());
    socket.on("error", (error) => finish(error));
    socket.on("connect", () => {
      const send = (bytes: Uint8Array | string) =>
        new Promise<void>((done, fail) => {
          if (settled) return fail(new Error("clamd closed the connection"));
          socket.write(bytes, (error) => (error ? fail(error) : done()));
        });
      write(send).catch((error: Error) => finish(error));
    });
  });
}

/** Whether clamd is up and answering. */
export async function ping(address: ClamdAddress): Promise<boolean> {
  try {
    const reply = await exchange(address, (send) => send("zPING\0"), 5_000);
    return reply.replace(/\0+$/, "").trim() === "PONG";
  } catch {
    return false;
  }
}

/** Streams a file to clamd and returns its verdict. */
export async function scanStream(
  address: ClamdAddress,
  body: ReadableStream<Uint8Array>,
  timeoutMs = 120_000,
): Promise<ScanVerdict> {
  const reply = await exchange(
    address,
    async (send) => {
      await send("zINSTREAM\0");
      const reader = body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.length > 0) await send(frame(value));
      }
      await send(new Uint8Array(4)); // a zero-length chunk ends the stream
    },
    timeoutMs,
  );
  return readVerdict(reply);
}
