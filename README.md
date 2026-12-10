# Subvault

Subvault is a Cardano subscription-vault project using Aiken, CIP-68 membership
tokens, MeshJS, and Next.js.

## Current status

The current app is a responsive **UI prototype** for the member portal and
provider dashboard. It includes CIP-30 wallet discovery/connection and local
demo interactions for subscribe, top-up, cancel, and provider collection.

**No Aiken validator, MeshJS transaction builder, or on-chain transaction
submission is wired up yet.** The app labels local-only actions as demo
interactions and does not report them as confirmed blockchain transactions.
Do not use the sample membership or vault data as on-chain state.

## Run locally

Requirements: Bun and the dependencies in `package.json`.

```bash
bun install
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). A Cardano CIP-30 wallet
extension is optional for previewing the interface. Use a wallet configured for
Preprod when testing wallet connection. Never enter or share a wallet seed
phrase with this application.

## Demo screens

- **Member portal:** sample CIP-68 membership card, vault balance, payment
  countdown, and activity.
- **Provider dashboard:** sample active, due, and underfunded vaults; search,
  status filter, and local-only single/batch collection actions.
- Sample action confirmations explicitly state that no transaction was
  submitted.

## Preprod transaction evidence

No transactions have been submitted from this repository. Add verified
Preprod transaction IDs here only after the on-chain contracts and wallet
transaction flows are implemented and tested:

| Flow | Preprod TxHash |
| --- | --- |
| Subscribe | Not available |
| Top-up | Not available |
| Cancel | Not available |
| Single collect (tier discount) | Not available |
| Late single collect | Not available |
| Batch collect (3 vaults) | Not available |
