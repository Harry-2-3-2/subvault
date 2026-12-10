use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction}
use mocktail.{complete, mint, mock_policy_id, mock_pub_key_hash, mocktail_tx}
use subscription as vault_script
use subvault/cip68
use subvault/types.{
  BatchCollect, BatchRedeemer, BurnPair, Cancel, Charge, MintPair, MintRedeemer,
  Subscribe, TopUp, VaultRedeemer,
}

test mint_redeemers_cover_pair_mint_and_burn() {
  let mint: MintRedeemer =
    MintPair { owner: mock_pub_key_hash(1) }
  let burn: MintRedeemer = BurnPair
  when mint is {
    MintPair { .. } -> True
    BurnPair -> False
  } && when burn is {
    MintPair { .. } -> False
    BurnPair -> True
  }
}

test vault_redeemers_cover_all_spend_actions() {
  let subscribe: VaultRedeemer =
    Subscribe { owner: mock_pub_key_hash(1) }
  let top_up: VaultRedeemer = TopUp
  let charge: VaultRedeemer = Charge
  let cancel: VaultRedeemer = Cancel
  when subscribe is {
    Subscribe { .. } -> True
    _ -> False
  } && when top_up is {
    TopUp -> True
    _ -> False
  } && when charge is {
    Charge -> True
    _ -> False
  } && when cancel is {
    Cancel -> True
    _ -> False
  }
}

test batch_redeemer_collects_with_one_constructor() {
  let redeemer: BatchRedeemer = BatchCollect
  let BatchCollect = redeemer
  True
}

fn burn_transaction(
  policy_id: PolicyId,
  reference_name: ByteArray,
  user_name: ByteArray,
  burn_reference: Bool,
  burn_user: Bool,
) -> Transaction {
  mocktail_tx()
    |> mint(burn_reference, -1, policy_id, reference_name)
    |> mint(burn_user, -1, policy_id, user_name)
    |> complete()
}

fn run_burn(policy_id: PolicyId, transaction: Transaction) -> Bool {
  let provider = address.from_verification_key(mock_pub_key_hash(1))
  let registry_policy = mock_policy_id(8)
  let registry_token_name = #"5355425641554c542d494e444558"
  vault_script.subscription.mint(
    provider,
    registry_policy,
    registry_token_name,
    BurnPair,
    policy_id,
    transaction,
  )
}

test burn_accepts_the_matching_cip68_pair() {
  let policy_id = mock_policy_id(0)
  let name = cip68.member_name(7)
  run_burn(
    policy_id,
    burn_transaction(
      policy_id,
      cip68.reference_name(name),
      cip68.user_name(name),
      True,
      True,
    ),
  )
}

test burn_rejects_an_unburned_reference_token() fail {
  let policy_id = mock_policy_id(0)
  let name = cip68.member_name(7)
  expect !run_burn(
    policy_id,
    burn_transaction(
      policy_id,
      cip68.reference_name(name),
      cip68.user_name(name),
      False,
      True,
    ),
  )
}

test burn_rejects_an_unburned_user_token() fail {
  let policy_id = mock_policy_id(0)
  let name = cip68.member_name(7)
  expect !run_burn(
    policy_id,
    burn_transaction(
      policy_id,
      cip68.reference_name(name),
      cip68.user_name(name),
      True,
      False,
    ),
  )
}

test burn_rejects_mismatched_asset_suffixes() {
  let policy_id = mock_policy_id(0)
  !run_burn(
    policy_id,
    burn_transaction(
      policy_id,
      cip68.reference_name(cip68.member_name(7)),
      cip68.user_name(cip68.member_name(8)),
      True,
      True,
    ),
  )
}
