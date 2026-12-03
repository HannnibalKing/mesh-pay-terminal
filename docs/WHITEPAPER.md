# Mesh Pay Terminal: offline merchant payments over LoRa

Version 0.1 — December 2026

## Abstract

Mesh Pay Terminal explores a merchant scanner that can take a small,
digitally signed payment request to a customer's phone through LoRa, a store
mesh, and a Bluetooth Low Energy (BLE) bridge. The design supports two
settlement models: issuer-backed fiat vouchers and crypto transactions. The
prototype is hardware-agnostic and demonstrates the protocol in software.

An offline receipt is provisional. It is not final payment confirmation until
a connected gateway reconciles the voucher or a blockchain reaches the
required confirmation depth.

## Scope

The initial target is a merchant device that scans an item barcode, produces a
payment request, and shows a provisional receipt after a phone approves it. A
LoRa-to-BLE gateway allows a normal phone to participate without an external
LoRa radio.

This work does not provide a Walmart integration and is not affiliated with
Walmart. A production retailer deployment would require its authorized APIs,
merchant acquiring agreements, privacy review, security assessment, and
certification.

## Why LoRa and BLE

LoRa provides kilometer-scale, low-power delivery where line-of-sight and
regional spectrum rules permit. Its low data rate makes it suitable only for
small requests and signed references, not full item catalogs or transaction
blobs.

BLE provides the fastest initial consumer path because it is widely available
on phones. A gateway translates a compact signed LoRa envelope into a BLE
characteristic or companion-app message. Neither interface should carry a
plaintext private key.

## Roles

- **Merchant terminal:** scans products, creates and signs a request, and
  verifies the response.
- **Customer wallet:** authenticates the request and signs a payment approval.
- **Mesh relay:** forwards bounded, deduplicated frames without reading them.
- **LoRa/BLE gateway:** translates between radio links and the phone app.
- **Settlement gateway:** sends reconciled payments to an issuer or chain.
- **Fiat issuer:** issues vouchers and maintains the authoritative ledger.
- **Crypto adapter:** estimates fees, broadcasts a transaction, and waits for
  confirmations.

## Transaction lifecycle

1. The terminal scans barcodes and calculates the requested minor-unit amount.
2. It signs a request containing a unique ID, amount, merchant, currency,
   timestamp, and short expiry.
3. The request traverses the LoRa mesh.
4. A gateway sends the request to the phone over BLE.
5. The phone authenticates the merchant and displays amount and identity.
6. The customer approves. The wallet signs an acceptance bound to the exact
   request, amount, currency, merchant, and expiry.
7. The response traverses the mesh to the terminal.
8. The terminal issues a provisional receipt and applies its risk policy.
9. Any internet gateway later submits the receipt to settlement infrastructure.

## Fiat voucher model

While online, an issuer credits a wallet with a signed, limited offline balance.
The app reserves an amount locally before creating the approval. It rejects:

- requests above the configured offline limit;
- requests above available balance;
- expired requests;
- repeated request IDs.

The issuer remains authoritative. It reconciles approvals, rejects invalid
signatures, resolves ordering and conflicts, and may maintain a fraud reserve.
Refunds should be issuer records, not LoRa-only events.

The production wallet should use a hardware-backed key and a monotonic secure
counter. A phone app without trusted storage is suitable only for a
low-value demonstration.

## Crypto model

Crypto removes issuer custody but does not remove the disconnected-finality
problem. For low-value purchases, the wallet signs a normal network
transaction and sends a compact reference through the LoRa gateway. The phone
hands the full transaction to the connected settlement gateway directly or
through BLE. The terminal treats it as unconfirmed until a connected node
broadcasts it and the network reaches the terminal's confirmation policy.

Network-specific constraints must be handled explicitly:

- UTXO or account-based nonce ordering;
- fee and gas market movement while offline;
- token contract and chain allowlists;
- replaceable transactions and reorg depth;
- stablecoin issuer controls or chain outages;
- address and payment-reference binding.

To keep LoRa packets small, the crypto profile sends a transaction reference.
The actual signed transaction remains on the phone and is handed to a
BLE-connected internet gateway for broadcast. A network that requires a large
transaction blob should not place it on LoRa.

## Double-spending and replay

No peer-to-peer mesh can guarantee global uniqueness while fully
disconnected. The system therefore limits offline risk:

1. Use signed one-time vouchers or account counters.
2. Protect wallet keys and counters with a secure element.
3. Set per-wallet, per-merchant, and global offline spend limits.
4. Cache processed request IDs and replay them only idempotently.
5. Require online settlement above the configured risk threshold.
6. Treat a radio acknowledgment as transport confirmation, not payment
   finality.
7. Reconcile promptly and maintain freeze/recovery workflows.

## Gateway protocol

The wire frame is an authenticated JSON prototype capped at 240 bytes. A
production implementation should move to deterministic CBOR or Protocol
Buffers, use binary keys and signatures, and add sequence, epoch, and relay
hop controls. A packet must be rejected if it is too large, malformed,
unsupported, expired, unsigned, or outside the local TTL policy.

See [PROTOCOL.md](PROTOCOL.md) for the current format and hardware mapping.

## Trust and privacy

The payment amount and merchant identity are sensitive in this prototype. A
production transport should add authenticated session encryption between wallet
and merchant, expose only rotating public identifiers, and encrypt data at rest.
Message authentication alone prevents modification but does not provide
confidentiality from relays.

Collect the minimum personal data necessary. Store customer keys locally,
rotate gateway session keys, and separate merchant audit data from mesh
telemetry. KYC, consent, retention, privacy disclosures, accessibility, and
regional payment requirements are deployment-specific obligations.

## Retail release control

For low-value goods, a retailer may accept the provisional receipt according to
its policy. For higher-value or regulated goods, checkout must wait for online
authorization. The terminal should expose explicit states:

- `requested`
- `customer_approved`
- `provisional`
- `settling`
- `settled`
- `rejected`
- `expired`
- `refunded`

## Proposed MVP hardware

- ESP32-S3
- SX1262-class LoRa module
- BLE 5 companion interface
- USB-C power and optional battery
- secure-element module
- small display and barcode scanner module
- merchant enclosure and regulatory-compliant antenna

The software simulator can be developed first; hardware is not required to
validate the state machine and packet boundary.

## Roadmap

1. Replace JSON frames with deterministic CBOR.
2. Add authenticated Noise-style merchant-wallet sessions.
3. Add persistent SQLite ledgers and idempotent settlement queues.
4. Define BLE GATT services and a phone test client.
5. Add a reference ESP32 gateway with hardware signing.
6. Add one sandbox fiat issuer and one testnet crypto adapter.
7. Commission threat modeling, privacy review, radio compliance, and payment
   counsel before a pilot.

## Production disclaimer

This design is not a substitute for licensed money movement, card acquiring,
cryptocurrency compliance, hardware certification, or independent security
review. Never use the prototype with real funds or private keys.

