use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/assets.{PolicyId, flatten, lovelace_of, quantity_of, tokens}
use cardano/transaction.{InlineDatum, Transaction}
use subvault/rules
use subvault/types.{CIP68, RegistryMintRedeemer, MintRegistry}

pub const registry_token_name = #"5355425641554c542d494e444558"

validator registry_policy(provider: VerificationKeyHash) {
  mint(
    redeemer: RegistryMintRedeemer,
    policy_id: PolicyId,
    transaction: Transaction,
  ) {
    let MintRegistry { seed } = redeemer
    let own_tokens = tokens(transaction.mint, policy_id) |> dict.to_pairs
    expect [Pair(name, quantity)] = own_tokens
    let registry_outputs = list.filter(transaction.outputs, fn(output) {
      quantity_of(output.value, policy_id, registry_token_name) == 1
    })
    expect [registry_output] = registry_outputs
    expect InlineDatum(datum_data) = registry_output.datum
    expect datum: CIP68 = datum_data
    and {
      name == registry_token_name,
      quantity == 1,
      list.has(transaction.extra_signatories, provider),
      list.any(
        transaction.inputs,
        fn(input) { input.output_reference == seed },
      ),
      list.length(registry_outputs) == 1,
      datum == rules.registry_metadata(1, seed),
      list.length(flatten(registry_output.value)) == 2,
      lovelace_of(registry_output.value) >= rules.minimum_vault_lovelace,
    }
  }

  else(_) {
    fail
  }
}
