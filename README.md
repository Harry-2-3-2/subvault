# Subvault

Subvault is a Cardano subscription-vault project using Aiken, CIP-68 membership
tokens, MeshJS, and Next.js.

## Current status

The repository contains Aiken Plutus V3 validators in `contract/subvault/`, a
MeshJS Preprod service layer, and a Next.js interface. Frontend and supporting
TypeScript code, including the App Router and tests, live under `src/`. The
transaction service builds and submits transactions only after the connected
CIP-30 wallet signs them. It does not store seed phrases or signing keys.

The Aiken sources compile and all current Aiken checks pass. The transaction
paths still require wallet-signed end-to-end Preprod verification before the
project should be treated as production-ready. No transaction IDs are claimed
until those transactions are actually submitted and indexed.

## Run locally

Requirements: Bun, Aiken, and the dependencies in `package.json`.

```bash
bun install
Copy-Item .env.example .env.local
# Set the Preprod provider address and Blockfrost project ID in .env.local.
bun run contracts:check
bun run contracts:build
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). A Cardano CIP-30 wallet
extension is optional for previewing the interface. Use a wallet configured for
Preprod when signing transactions. CIP-30 distinguishes testnet from mainnet,
but does not distinguish Preprod from Preview; the app's Koios provider is
fixed to Preprod. Never enter or share a wallet seed phrase with this application.

## Deployment setup

1. Configure `APP_WALLET_ADDRESS` to the provider's Preprod payment
   address.
2. Run `bun run contracts:build`, then start the app. At initialization, the
   provider wallet automatically selects a spendable pure-ADA UTxO as the
   one-shot registry seed. Its reference is recorded in the on-chain mint
   redeemer and registry datum. The provider connects the matching wallet and
   initializes the registry once. Initialization also
   registers the script reward credential used by batch/single charge
   validation.
3. Set `BLOCKFROST_PREPROD_PROJECT_ID` in `.env.local` for server-side
   transaction verification. Subscribers connect a Preprod wallet to subscribe,
   top up, or cancel. The provider connects the configured provider wallet to
   collect charges.

The MeshJS transaction builder reads/evaluates through Blockfrost Preprod and submits
only via the connected wallet. After submission, a server-only Blockfrost
Preprod endpoint independently checks the transaction hash and block. The
Blockfrost project ID is never exposed to the browser. The `NEXT_PUBLIC_*`
settings are public deployment parameters, not secrets. Do not put a mnemonic or
signing key in environment files.

## Cardano integration tests

Run the unit tests with `bun run test`. They use Jest and do not submit
transactions.

The Cardano integration tests in `src/tests/mesh.test.ts` are skipped by
default. To run them against a funded Preprod wallet, set
`RUN_CARDANO_INTEGRATION_TESTS=true` and `APP_MNEMONIC` as shell
process variables for the test command. Do not commit the mnemonic or place it
in `.env.example`; the tests submit real transactions and require transaction
fees and collateral.

## On-chain design

- The registry policy is parameterized by the provider payment key. Its mint
  redeemer supplies a one-shot seed UTxO, which is consumed and recorded in the
  registry datum on-chain.
- The subscription validator is parameterized by the provider address and
  registry policy ID. It handles registry subscription, member vault spending,
  membership mint/burn, and the zero-withdrawal batch check.
- Subscription validation requires the provider to receive at least the base
  fee, allowing the provider wallet to subscribe without counting its change as
  an invalid exact-payment mismatch.
- CIP-68 #100 reference tokens stay with the vault; #222 user tokens are sent
  to the subscriber. Vault state is kept in the inline datum.
- Charge and batch transactions use the validator's zero-amount withdrawal
  handler as the shared validation point. Each vault input still checks its
  own exact datum and balance transition.
- The app checks continuing-output min-UTxO using the current Preprod protocol
  parameters, with the contract's 2 ADA minimum reserve as an additional floor.

## Preprod transaction evidence

No transactions have been submitted from this repository. Add verified
Preprod transaction IDs only after signing and confirming each flow:

| Flow                           | Preprod TxHash |
| ------------------------------ | -------------- |
| Subscribe                      | Not available  |
| Top-up                         | Not available  |
| Cancel                         | Not available  |
| Single collect (tier discount) | Not available  |
| Late single collect            | Not available  |
| Batch collect (3 vaults)       | Not available  |
