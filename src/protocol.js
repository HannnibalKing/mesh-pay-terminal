import { verifyPayload } from "./crypto.js";

export const PROTOCOL_VERSION = 1;
export const FRAME_LIMIT = 240;

const requiredFields = ["version", "type", "requestId", "payload", "signature", "publicKey"];
const types = ["payment_request", "payment_approval", "receipt"];
const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function createFrame(type, requestId, payload, signature, publicKey) {
  const frame = {
    version: PROTOCOL_VERSION,
    type,
    requestId,
    payload,
    signature,
    publicKey
  };
  const encoded = encodeFrame(frame);
  assertFrameSize(encoded);
  return frame;
}

export function encodeFrame(frame) {
  validateRequiredShape(frame);
  const requestId = uuidBytes(frame.requestId);
  const publicKey = Buffer.from(frame.publicKey, "base64url");
  const signature = Buffer.from(frame.signature, "base64url");
  if (publicKey.length !== 32 || signature.length !== 64) {
    throw new Error("Invalid public key or signature encoding");
  }
  const payload = Buffer.from(JSON.stringify(compactPayload(frame.type, frame.payload)));
  const header = Buffer.from([
    0x4d,
    0x50,
    frame.version,
    types.indexOf(frame.type)
  ]);
  const bytes = Buffer.concat([header, requestId, publicKey, signature, payload]);
  assertFrameSize(bytes);
  return bytes;
}

export function decodeFrame(bytes) {
  if (!Buffer.isBuffer(bytes)) {
    throw new TypeError("A LoRa frame must be provided as a Buffer");
  }
  assertFrameSize(bytes);

  if (bytes.length < 119 || bytes[0] !== 0x4d || bytes[1] !== 0x50) {
    throw new Error("Invalid payment frame header");
  }
  const type = types[bytes[3]];
  if (!type) {
    throw new Error("Unsupported payment frame type");
  }

  let payloadValues;
  try {
    payloadValues = JSON.parse(textDecoder.decode(bytes.subarray(116)));
  } catch {
    throw new Error("Invalid payment frame payload");
  }
  const frame = {
    version: bytes[2],
    type,
    requestId: uuidText(bytes.subarray(4, 20)),
    payload: expandPayload(type, payloadValues, uuidText(bytes.subarray(4, 20))),
    publicKey: bytes.subarray(20, 52).toString("base64url"),
    signature: bytes.subarray(52, 116).toString("base64url")
  };
  validateFrame(frame);
  return frame;
}

export function validateFrame(frame) {
  validateRequiredShape(frame);
  if (frame.version !== PROTOCOL_VERSION) {
    throw new Error("Unsupported payment protocol version");
  }
  if (!types.includes(frame.type)) {
    throw new Error("Unsupported payment frame type");
  }
  if (typeof frame.requestId !== "string" || frame.requestId.length < 8) {
    throw new Error("Invalid request ID");
  }
  if (!verifyPayload(frame.payload, frame.signature, frame.publicKey)) {
    throw new Error("Invalid payment frame signature");
  }
  return true;
}

function validateRequiredShape(frame) {
  if (!frame || typeof frame !== "object" || Array.isArray(frame)) {
    throw new Error("Payment frame must be an object");
  }
  for (const field of requiredFields) {
    if (!(field in frame)) {
      throw new Error(`Payment frame is missing ${field}`);
    }
  }
}

function assertFrameSize(bytes) {
  if (bytes.length > FRAME_LIMIT) {
    throw new Error(`LoRa frame exceeds ${FRAME_LIMIT} bytes`);
  }
}

function compactPayload(type, payload) {
  if (type === "payment_request") {
    return [
      payload.merchantId,
      payload.amountMinor,
      payload.currency,
      payload.createdAt,
      payload.expiresAt
    ];
  }
  if (type === "payment_approval") {
    return [
      payload.nonce,
      payload.merchantId,
      payload.amountMinor,
      payload.currency,
      payload.walletId,
      payload.method,
      Math.floor(payload.issuedAt / 1000),
      Math.floor(payload.expiresAt / 1000),
      payload.network ?? null,
      payload.transactionReference ?? null
    ];
  }
  return payload;
}

function expandPayload(type, values, requestId) {
  if (!Array.isArray(values)) {
    return values;
  }
  if (type === "payment_request" && values.length === 5) {
    const [merchantId, amountMinor, currency, createdAt, expiresAt] = values;
    return { merchantId, amountMinor, currency, createdAt, expiresAt };
  }
  if (type === "payment_approval" && values.length === 10) {
    const [
      nonce,
      merchantId,
      amountMinor,
      currency,
      walletId,
      method,
      issuedAt,
      expiresAt,
      network,
      transactionReference
    ] = values;
    return {
      nonce,
      requestId,
      merchantId,
      amountMinor,
      currency,
      walletId,
      method,
      issuedAt: issuedAt * 1000,
      expiresAt: expiresAt * 1000,
      ...(network ? { network } : {}),
      ...(transactionReference ? { transactionReference } : {})
    };
  }
  return values;
}

function uuidBytes(value) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error("Request ID must be a UUID");
  }
  return Buffer.from(value.replaceAll("-", ""), "hex");
}

function uuidText(bytes) {
  const value = bytes.toString("hex");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

