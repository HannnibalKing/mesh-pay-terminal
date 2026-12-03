import { createIdentity } from "./crypto.js";
import { BleGateway, MeshNetwork } from "./bridge.js";
import { TerminalScanner } from "./scanner.js";
import { FiatVoucherSettlement, SettlementService } from "./settlement.js";
import { Wallet } from "./wallet.js";

const merchantIdentity = createIdentity();
const customerIdentity = createIdentity();
const scanner = new TerminalScanner(
  "store-7-terminal-2",
  merchantIdentity,
  [
    { barcode: "000123", name: "Reference apples", priceMinor: 325 },
    { barcode: "000456", name: "Reference coffee", priceMinor: 899 }
  ],
  { expiryMs: 5 * 60_000 }
);
const wallet = new Wallet("customer-demo", customerIdentity, {
  voucherBalanceMinor: 5000,
  maxOfflineMinor: 5000
});
const mesh = new MeshNetwork();
const gateway = new BleGateway("phone-bridge-1", mesh);

const request = scanner.scan(["000123", "000456"]);
console.log(`LoRa request: ${request.requestId}`);
console.log(`Amount: ${(request.payload.amountMinor / 100).toFixed(2)} ${request.payload.currency}`);

gateway.attachPhone((frame) => {
  const approval = wallet.approve(frame);
  const receipt = scanner.receiveApproval(approval, request);
  const settled = new FiatVoucherSettlement(new SettlementService()).reconcile(receipt);
  console.log(`Receipt: ${settled.status} (${settled.method})`);
  console.log(`Offline balance: ${wallet.voucherBalanceMinor} minor units`);
});

mesh.broadcast(request, scanner.terminalId);

