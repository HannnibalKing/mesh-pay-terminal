export class SettlementService {
  constructor() {
    this.reconciledRequests = new Set();
  }

  settle(receipt) {
    if (receipt.status !== "provisional") {
      throw new Error("Only provisional receipts can be settled");
    }
    if (this.reconciledRequests.has(receipt.requestId)) {
      throw new Error("Receipt has already been reconciled");
    }
    this.reconciledRequests.add(receipt.requestId);
    return {
      ...receipt,
      status: "settled",
      settledAt: Date.now()
    };
  }
}

export class FiatVoucherSettlement {
  constructor(settlementService) {
    this.settlementService = settlementService;
  }

  reconcile(receipt) {
    if (receipt.method !== "fiat_voucher") {
      throw new Error("This adapter only handles fiat vouchers");
    }
    return this.settlementService.settle(receipt);
  }
}

export class CryptoSettlement {
  constructor(settlementService, broadcaster) {
    this.settlementService = settlementService;
    this.broadcaster = broadcaster;
  }

  async reconcile(receipt, approval) {
    if (receipt.method !== "crypto") {
      throw new Error("This adapter only handles crypto payments");
    }
    const broadcast = await this.broadcaster(approval.payload.transactionReference);
    if (broadcast.confirmations < 1) {
      throw new Error("Crypto payment is not confirmed");
    }
    return {
      ...this.settlementService.settle(receipt),
      network: approval.payload.network,
      transactionHash: broadcast.transactionHash,
      confirmations: broadcast.confirmations
    };
  }
}

