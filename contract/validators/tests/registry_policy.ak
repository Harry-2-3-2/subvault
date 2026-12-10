use aiken/crypto.{VerificationKeyHash}
use cardano/address
use cardano/assets.{PolicyId, from_asset, from_lovelace, merge}
use cardano/transaction.{OutputReference, Transaction}
use mocktail.{
  complete, mint, mock_policy_id, mock_pub_key_hash, mock_utxo_ref,
  mocktail_tx, required_signer_hash, tx_in, tx_out, tx_out_inline_datum,
}
use registry_policy as registry_script
use subvault/rules
use subvault/types.{MintRegistry, RegistryMintRedeemer}

fn registry_transaction(
  policy_id: PolicyId,
  provider: VerificationKeyHash,
  redeemer_seed: OutputReference,
  input_seed: OutputReference,
  signed_by_provider: Bool,
) -> Transaction {
  // Tên registry dùng trong test; production cung cấp tên qua tham số validator.
  let registry_token_name = #"5355425641554c542d494e444558"
  let datum: Data = rules.registry_metadata(1, redeemer_seed)
  mocktail_tx()
    |> tx_in(
        True,
        input_seed.transaction_id,
        input_seed.output_index,
        from_lovelace(5_000_000),
        address.from_verification_key(provider),
      )
    |> mint(True, 1, policy_id, registry_token_name)
    |> tx_out(
        True,
        address.from_script(mock_policy_id(8)),
        merge(
          from_lovelace(rules.minimum_vault_lovelace),
          from_asset(
            policy_id,
            registry_token_name,
            1,
          ),
        ),
      )
    |> tx_out_inline_datum(True, datum)
    |> required_signer_hash(signed_by_provider, provider)
    |> complete()
}

fn run_registry(
  policy_id: PolicyId,
  provider: VerificationKeyHash,
  redeemer_seed: OutputReference,
  transaction: Transaction,
) -> Bool {
  // Tạo redeemer chứa seed UTxO cần tiêu.
  let redeemer: RegistryMintRedeemer =
    MintRegistry { seed: redeemer_seed }
  // Tạo tên asset registry cho invocation test.
  let registry_token_name = #"5355425641554c542d494e444558"
  registry_script.registry_policy.mint(
    provider,
    registry_token_name,
    redeemer,
    policy_id,
    transaction,
  )
}

test registry_mint_accepts_provider_seed_and_records_it() {
  let provider = mock_pub_key_hash(1)
  let policy_id = mock_policy_id(0)
  let seed = mock_utxo_ref(2, 0)
  run_registry(
    policy_id,
    provider,
    seed,
    registry_transaction(policy_id, provider, seed, seed, True),
  )
}

test registry_mint_rejects_seed_not_spent() {
  let provider = mock_pub_key_hash(1)
  let policy_id = mock_policy_id(0)
  let redeemer_seed = mock_utxo_ref(2, 0)
  let other_input = mock_utxo_ref(3, 0)
  !run_registry(
    policy_id,
    provider,
    redeemer_seed,
    registry_transaction(
      policy_id,
      provider,
      redeemer_seed,
      other_input,
      True,
    ),
  )
}

test registry_mint_requires_provider_signature() {
  let provider = mock_pub_key_hash(1)
  let policy_id = mock_policy_id(0)
  let seed = mock_utxo_ref(2, 0)
  !run_registry(
    policy_id,
    provider,
    seed,
    registry_transaction(policy_id, provider, seed, seed, False),
  )
}
