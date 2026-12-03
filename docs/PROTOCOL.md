# Protocol 0.1

## Profile

The current profile is intentionally simple and exists for simulation:

- UTF-8 JSON envelope
- 240-byte hard frame limit
- Ed25519 signatures
- 60-second default request expiry
- in-memory replay cache

It is not the production wire format.

## Envelope

```json
{
  "version": 1,
  "type": "payment_request",
  "requestId": "uuid",
  "payload": {},
  "signature": "base64url-ed25519-signature",
  "publicKey": "PEM public key"
}
```

Supported types:

- `payment_request`
- `payment_approval`
- `receipt`

## Request payload

```json
{
  "merchantId": "store-7-terminal-2",
  "amountMinor": 1224,
  "currency": "USD",
  "createdAt": 1796256000000,
  "expiresAt": 1796256060000
}
```

Amounts are integer minor units. They must never be floating-point currency
values.

## Approval payload

```json
{
  "nonce": "uuid",
  "requestId": "request-uuid",
  "merchantId": "store-7-terminal-2",
  "amountMinor": 1224,
  "currency": "USD",
  "walletId": "customer-wallet",
  "method": "fiat_voucher",
  "issuedAt": 1796256001000,
  "expiresAt": 1796256060000
}
```

For crypto, add `network` and a `transactionReference` no longer than 24
characters. The full signed transaction stays with the phone or settlement
gateway; it is not sent over LoRa.

## LoRa-to-BLE bridge

A production gateway should define a BLE GATT service with:

- a notify characteristic for requests arriving over LoRa;
- a write characteristic for customer approvals;
- a read characteristic for gateway status, firmware, and supported profile;
- challenge-response pairing before accepting write access.

The phone app must revalidate every frame. Being paired with BLE is not proof
that a merchant request is authentic. The app should show the verified
merchant name, amount, currency, and risk state before signing.

## Relay rules

Relays should:

- verify signature and size before forwarding;
- cache a bounded identifier set for deduplication;
- decrement TTL;
- rate-limit senders and hop counts;
- avoid exposing local customer metadata in logs;
- return only transport acknowledgments.

## Production changes

- Replace PEM public keys and JSON with compact binary identifiers.
- Add protocol and firmware feature negotiation.
- Bind merchant public keys to an authenticated registry.
- Add authenticated encryption and key rotation.
- Fragment only when the profile explicitly permits it.
- Store replay and settlement state durably.
- Include regulatory and radio duty-cycle controls.

