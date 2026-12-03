import assert from "node:assert/strict";
import test from "node:test";
import { createIdentity } from "../src/crypto.js";
import { BleGateway, MeshNetwork } from "../src/bridge.js";
import { decodeFrame, encodeFrame } from "../src/protocol.js";
import { TerminalScanner } from "../src/scanner.js";
import { CryptoSettlement, FiatVoucherSettlement, SettlementService } from "../src/settlement.js";
import { Wallet } from "../src/wallet.js";

function fixture() {
  const scanner = new TerminalScanner(
    "terminal-1",
    createIdentity(),
    [{ barcode: "1", name: "Item", priceMinor: 250 }]
  );
  const wallet = new Wallet("wallet-1", createIdentity(), {
    voucherBalanceMinor: 1000,
    maxOfflineMinor: 500
  });
  return { scanner, wallet };
}

test("scans items and creates a reversible signed frame", () => {
  const { scanner } = fixture();
  const request = scanner.scan(["1"]);
  assert.deepEqual(decodeFrame(encodeFrame(request)), request);
  assert.equal(request.payload.amountMinor, 250);
});

test("fiat approval deducts balance and settles once", () => {
  const { scanner, wallet } = fixture();
  const request = scanner.scan(["1"]);
  const approval = wallet.approve(request);
  const receipt = scanner.receiveApproval(approval, request);
  const service = new FiatVoucherSettlement(new SettlementService());

  assert.equal(receipt.status, "provisional");
  assert.equal(wallet.voucherBalanceMinor, 750);
  assert.equal(service.reconcile(receipt).status, "settled");
  assert.throws(() => wallet.approve(request), /already approved/);
  assert.throws(() => service.reconcile(receipt), /already been reconciled/);
});

test("rejects tampering", () => {
  const { scanner, wallet } = fixture();
  const request = scanner.scan(["1"]);
  request.payload.amountMinor = 1;
  assert.throws(() => wallet.approve(request), { message: "Invalid payment frame signature" });
});

test("enforces offline limits", () => {
  const { scanner, wallet } = fixture();
  const request = scanner.createRequest(501);
  assert.throws(() => wallet.approve(request), /offline spend limit/);
});

test("bridges a request to the BLE phone handler", () => {
  const { scanner } = fixture();
  const mesh = new MeshNetwork();
  const gateway = new BleGateway("gateway-1", mesh);
  let received;
  gateway.attachPhone((frame) => {
    received = frame;
  });

  const request = scanner.scan(["1"]);
  mesh.broadcast(request, scanner.terminalId);
  assert.equal(received.requestId, request.requestId);
});

test("crypto requires a signed payload and a confirmation", async () => {
  const { scanner, wallet } = fixture();
  const request = scanner.scan(["1"]);
  const approval = wallet.approve(request, {
    method: "crypto",
    transactionReference: "demo-ref-123"
  });
  const receipt = scanner.receiveApproval(approval, request);
  const service = new CryptoSettlement(
    new SettlementService(),
    async () => ({ transactionHash: "0xdemo", confirmations: 1 })
  );

  const settled = await service.reconcile(receipt, approval);
  assert.equal(settled.status, "settled");
  assert.equal(settled.transactionHash, "0xdemo");
});

