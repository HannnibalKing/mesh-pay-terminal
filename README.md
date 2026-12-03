# Mesh Pay Terminal

An early reference implementation for merchant payment scanners that exchange
small, signed payment messages over LoRa and bridge those messages to a phone
over Bluetooth Low Energy (BLE).

> **Status:** research prototype. It does not move real money or guarantee
> offline transaction finality. Do not use it in production.

## What is included

- A barcode-style merchant scanner simulator.
- Compact LoRa payment-intent frames.
- Signed, replay-resistant customer approvals.
- An in-memory LoRa mesh and LoRa-to-BLE gateway.
- Fiat voucher and crypto transaction adapters.
- Offline duplicate and expiry checks.
- A whitepaper and protocol specification.

Walmart is referenced only as an example large-retailer use case. This project
is independent, is not affiliated with Walmart, and cannot access or imitate a
Walmart checkout or bank integration.

## Fastest path

The simulator needs Node.js 20+ and no third-party packages:

```powershell
npm test
npm start
```

The first hardware path is an ESP32-S3 with LoRa and BLE. The ESP32 acts as a
gateway: the phone sends a signed payment approval through BLE, and the gateway
forwards compact bytes across LoRa. A direct-LoRa phone is optional.

## Payment flow

```text
scanner -> payment request -> LoRa mesh -> BLE gateway -> phone app
phone app -> signed approval -> BLE gateway -> LoRa mesh -> merchant
merchant -> provisional receipt -> settlement gateway -> issuer/chain
```

Both payment methods are provisional while disconnected:

- **Fiat:** the issuer creates offline-limited signed vouchers.
- **Crypto:** the wallet produces a signed transaction payload, or a signed
  payment authorization for a supported network.

The merchant must not release high-value goods solely on a mesh receipt.
Reconciliation, confirmations, expiry, fraud controls, and spend limits remain
the issuer's responsibility.

## Architecture

| Module | Purpose |
| --- | --- |
| `src/scanner.js` | Builds checkout requests from a catalog and scanned IDs |
| `src/protocol.js` | Encodes and validates bounded payment frames |
| `src/crypto.js` | Creates Ed25519 identities and verifies signatures |
| `src/wallet.js` | Enforces local voucher limits and signs approvals |
| `src/bridge.js` | Simulates LoRa mesh delivery and BLE phone bridging |
| `src/settlement.js` | Models fiat and crypto settlement adapters |

## Example

```javascript
import { createIdentity } from "./src/crypto.js";
import { Wallet } from "./src/wallet.js";
import { TerminalScanner } from "./src/scanner.js";
import { MeshNetwork, BleGateway } from "./src/bridge.js";

const customer = createIdentity();
const merchant = createIdentity();
const wallet = new Wallet("customer-1", customer);
const scanner = new TerminalScanner("store-7-terminal-2", merchant, [
  { barcode: "012345", name: "Reference item", priceMinor: 425 }
]);
const mesh = new MeshNetwork();
const gateway = new BleGateway("phone-bridge-1", mesh);
```

Read [the whitepaper](docs/WHITEPAPER.md) and
[the protocol](docs/PROTOCOL.md) before implementing hardware or a payment
provider.

## Project boundaries

This MVP intentionally excludes:

- bank, card-network, Walmart, or point-of-sale integrations;
- private-key storage on a real phone or secure element;
- production LoRa channel planning and radio certification;
- KYC, AML, sanctions, tax, refunds, and dispute workflows;
- production custody, exchange-rate, gas, and chain-finality handling.

## License

All rights reserved. See [LICENSE](LICENSE).

