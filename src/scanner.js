import { randomUUID } from "node:crypto";
import { createFrame, validateFrame } from "./protocol.js";
import { signPayload, verifyPayload } from "./crypto.js";

export class TerminalScanner {
  constructor(terminalId, identity, catalog, options = {}) {
    this.terminalId = terminalId;
    this.identity = identity;
    this.catalog = new Map(catalog.map((item) => [item.barcode, item]));
    this.receivedApprovals = new Set();
    this.defaultCurrency = options.currency ?? "USD";
    this.expiryMs = options.expiryMs ?? 60_000;
  }

  scan(barcodes) {
    const items = barcodes.map((barcode) => {
      const item = this.catalog.get(barcode);
      if (!item) {
        throw new Error(`Unknown barcode: ${barcode}`);
      }
      return item;
    });
    const amountMinor = items.reduce((sum, item) => sum + item.priceMinor, 0);
    return this.createRequest(amountMinor);
  }

  createRequest(amountMinor) {
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
      throw new Error("Payment amount must be a positive integer");
    }
    const requestId = randomUUID();
    const createdAt = Math.floor(Date.now() / 1000) * 1000;
    const payload = {
      merchantId: this.terminalId,
      amountMinor,
      currency: this.defaultCurrency,
      createdAt,
      expiresAt: createdAt + this.expiryMs
    };
    return createFrame(
      "payment_request",
      requestId,
      payload,
      signPayload(payload, this.identity),
      this.identity.publicKey
    );
  }

  receiveApproval(approval, request) {
    validateFrame(approval);
    if (!verifyPayload(request.payload, request.signature, request.publicKey)) {
      throw new Error("The matching payment request is invalid");
    }
    if (approval.requestId !== request.requestId) {
      throw new Error("Approval does not match the payment request");
    }
    if (approval.payload.merchantId !== request.payload.merchantId) {
      throw new Error("Approval targets another merchant");
    }
    if (approval.payload.amountMinor !== request.payload.amountMinor) {
      throw new Error("Approval amount differs from the payment request");
    }
    if (approval.payload.currency !== request.payload.currency) {
      throw new Error("Approval currency differs from the payment request");
    }
    if (approval.payload.expiresAt <= Date.now()) {
      throw new Error("Payment approval has expired");
    }
    if (this.receivedApprovals.has(approval.requestId)) {
      throw new Error("Payment approval has already been accepted");
    }
    this.receivedApprovals.add(approval.requestId);
    return {
      status: "provisional",
      requestId: approval.requestId,
      method: approval.payload.method,
      amountMinor: approval.payload.amountMinor,
      currency: approval.payload.currency,
      receivedAt: Date.now()
    };
  }
}

