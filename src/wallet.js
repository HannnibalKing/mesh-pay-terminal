import { randomBytes } from "node:crypto";
import { createFrame, validateFrame } from "./protocol.js";
import { signPayload } from "./crypto.js";

export class Wallet {
  constructor(walletId, identity, options = {}) {
    this.walletId = walletId;
    this.identity = identity;
    this.voucherBalanceMinor = options.voucherBalanceMinor ?? 0;
    this.maxOfflineMinor = options.maxOfflineMinor ?? 5000;
    this.spentRequests = new Set();
    this.cryptoNetwork = options.cryptoNetwork ?? "evm-demo";
  }

  approve(requestFrame, options = {}) {
    validateFrame(requestFrame);
    const { payload } = requestFrame;
    if (payload.merchantId === this.walletId) {
      throw new Error("A wallet cannot pay itself");
    }
    if (payload.expiresAt <= Date.now()) {
      throw new Error("Payment request has expired");
    }
    if (this.spentRequests.has(requestFrame.requestId)) {
      throw new Error("Payment request was already approved");
    }

    const method = options.method ?? "fiat_voucher";
    const approval = {
      nonce: randomBytes(12).toString("base64url"),
      requestId: requestFrame.requestId,
      merchantId: payload.merchantId,
      amountMinor: payload.amountMinor,
      currency: payload.currency,
      walletId: this.walletId,
      method,
      issuedAt: Math.floor(Date.now() / 1000) * 1000,
      expiresAt: payload.expiresAt
    };

    if (method === "fiat_voucher") {
      this.authorizeVoucher(approval);
    } else if (method === "crypto") {
      approval.network = this.cryptoNetwork;
      approval.transactionReference = options.transactionReference;
      if (!approval.transactionReference || approval.transactionReference.length > 24) {
        throw new Error("Crypto approval requires a transaction reference of at most 24 characters");
      }
    } else {
      throw new Error("Unsupported payment method");
    }

    this.spentRequests.add(requestFrame.requestId);
    return createFrame(
      "payment_approval",
      requestFrame.requestId,
      approval,
      signPayload(approval, this.identity),
      this.identity.publicKey
    );
  }

  authorizeVoucher(approval) {
    if (approval.amountMinor > this.maxOfflineMinor) {
      throw new Error("Amount exceeds the offline spend limit");
    }
    if (approval.amountMinor > this.voucherBalanceMinor) {
      throw new Error("Insufficient offline voucher balance");
    }
    this.voucherBalanceMinor -= approval.amountMinor;
  }
}

