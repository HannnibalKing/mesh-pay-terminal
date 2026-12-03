import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify
} from "node:crypto";

export function createIdentity() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKey: publicKey.export({ type: "spki", format: "der" })
      .subarray(-32)
      .toString("base64url"),
    privateKey: privateKey.export({ type: "pkcs8", format: "pem" })
  };
}

export function stableBytes(value) {
  return Buffer.from(JSON.stringify(value));
}

export function transactionId(value) {
  return createHash("sha256").update(stableBytes(value)).digest("hex");
}

export function signPayload(payload, identity) {
  const signature = sign(null, stableBytes(payload), identity.privateKey);
  return signature.toString("base64url");
}

export function verifyPayload(payload, signature, publicKey) {
  if (typeof signature !== "string") {
    return false;
  }

  try {
    const rawKey = Buffer.from(publicKey, "base64url");
    if (rawKey.length !== 32) {
      return false;
    }
    const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
    const key = createPublicKey({
      key: Buffer.concat([spkiPrefix, rawKey]),
      type: "spki",
      format: "der"
    });
    return verify(
      null,
      stableBytes(payload),
      key,
      Buffer.from(signature, "base64url")
    );
  } catch {
    return false;
  }
}

