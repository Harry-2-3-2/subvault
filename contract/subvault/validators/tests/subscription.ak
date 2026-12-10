use cardano/address
use cardano/assets.{PolicyId}
use cardano/transaction.{Transaction}
use mocktail.{complete, mint, mock_policy_id, mock_pub_key_hash, mocktail_tx}
use subscription as vault_script
use subvault/cip68
use subvault/types.{BurnPair}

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
  vault_script.subscription.mint(
    provider,
    mock_policy_id(8),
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
