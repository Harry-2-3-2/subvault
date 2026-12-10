use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite}
use aiken/primitive/bytearray
use cardano/address.{Address, Credential, Script, VerificationKey}
use cardano/assets.{
  PolicyId, flatten, lovelace_of, quantity_of, tokens,
}
use cardano/certificate.{Certificate, RegisterCredential}
use cardano/transaction.{
  Input, InlineDatum, Output, OutputReference, Transaction, find_input,
}
use subvault/cip68
use subvault/rules
use subvault/types.{
  BatchCollect, BatchRedeemer, BurnPair, CIP68, Cancel, Charge, MintPair,
  MintRedeemer, Subscribe, TopUp, VaultRedeemer,
}

// Validator subscription nhận tham số registry tại thời điểm biên dịch.
// registry_token_name không còn là hằng số cứng trong contract.
validator subscription(
  provider_address: Address,
  registry_policy: PolicyId,
  registry_token_name: ByteArray,
) {
  // Nhánh mint xử lý việc mint hoặc burn cặp token thành viên CIP68.
  mint(
    redeemer: MintRedeemer,
    policy_id: PolicyId,
    transaction: Transaction,
  ) {
    // Phân loại hành động mint theo redeemer.
    when redeemer is {
      MintPair { owner } ->
        // MintPair yêu cầu chạy quy trình đăng ký subscription.
        valid_subscription(
          provider_address,
          registry_policy,
          registry_token_name,
          policy_id,
          owner,
          transaction,
        )
      // BurnPair yêu cầu burn đúng cặp reference/user token.
      BurnPair -> valid_pair_burn(policy_id, transaction)
    }
  }

  // Nhánh spend xử lý UTxO registry hoặc vault thành viên.
  spend(
    datum_opt: Option<CIP68>,
    redeemer: VaultRedeemer,
    output_reference: OutputReference,
    transaction: Transaction,
  ) {
    // Yêu cầu UTxO chi tiêu phải có datum CIP68.
    expect Some(datum) = datum_opt
    // Tìm input hiện tại bằng output reference để xác định chính xác UTxO.
    expect Some(own_input) =
      find_input(transaction.inputs, output_reference)
    // Lấy policy của vault từ payment credential của UTxO.
    expect Script(policy_id) = own_input.output.address.payment_credential

    // Phân loại datum theo trường "kind".
    when rules.metadata_bytes(datum, #"6b696e64") is {
      #"7265676973747279" ->
        // Datum registry chỉ cho phép đăng ký thành viên.
        when redeemer is {
          Subscribe { owner } ->
            valid_subscription(
              provider_address,
              registry_policy,
              registry_token_name,
              policy_id,
              owner,
              transaction,
            )
          // Các hành động khác không hợp lệ trên registry.
          _ -> False
        }
      #"6d656d626572" ->
        // Datum member cho phép nạp tiền, yêu cầu charge hoặc hủy.
        when redeemer is {
          TopUp -> valid_top_up(own_input, policy_id, transaction)
          Charge -> valid_charge_request(own_input, policy_id, transaction)
          Cancel -> valid_cancel(own_input, policy_id, transaction)
          // Redeemer Subscribe không hợp lệ với member datum.
          _ -> False
        }
      // Từ chối mọi kind không được định nghĩa.
      _ -> False
    }
  }

  withdraw(
    redeemer: BatchRedeemer,
    credential: Credential,
    transaction: Transaction,
  ) {
    let BatchCollect = redeemer
    when credential is {
      Script(script_hash) ->
        valid_batch(
          provider_address,
          script_hash,
          credential,
          transaction,
        )
      VerificationKey(_) -> False
    }
  }

  publish(_redeemer: Data, certificate: Certificate, transaction: Transaction) {
    expect VerificationKey(provider_key) = provider_address.payment_credential
    when certificate is {
      RegisterCredential { credential: Script(_), .. } ->
        list.has(transaction.extra_signatories, provider_key)
      _ -> False
    }
  }

  else(_) {
    fail
  }
}

fn valid_subscription(
  provider_address: Address,
  registry_policy: PolicyId,
  registry_token_name: ByteArray,
  membership_policy: PolicyId,
  owner: VerificationKeyHash,
  transaction: Transaction,
) -> Bool {
  let script_address = address.from_script(membership_policy)
  let registry_inputs = list.filter(transaction.inputs, fn(input) {
    input.output.address == script_address
      && quantity_of(
        input.output.value,
        registry_policy,
      registry_token_name
      ) == 1
  })

  expect [registry_input] = registry_inputs
  expect InlineDatum(registry_data) = registry_input.output.datum
  expect registry: CIP68 = registry_data
  let next_id = rules.metadata_int(registry, #"6e6578745f6964")
  let registry_kind = rules.metadata_bytes(registry, #"6b696e64")
  let seed_transaction_id =
    rules.metadata_bytes(registry, #"736565645f74785f68617368")
  let seed_output_index =
    rules.metadata_int(registry, #"736565645f6f75747075745f696e646578")

  let lower = transaction.validity_range.lower_bound
  let upper = transaction.validity_range.upper_bound
  expect Finite(start) = lower.bound_type
  expect Finite(end) = upper.bound_type
  let due = rules.next_due_time(end)
  let owner_data: Data = owner
  let expected_member = rules.member_metadata(next_id, 1, due, owner_data)
  let expected_registry = rules.registry_metadata(
    next_id + 1,
    OutputReference {
      transaction_id: seed_transaction_id,
      output_index: seed_output_index,
    },
  )

  let registry_outputs = list.filter(transaction.outputs, fn(output) {
    output.address == script_address
      && quantity_of(
        output.value,
        registry_policy,
      registry_token_name
      ) == 1
  })
  expect [registry_output] = registry_outputs
  expect InlineDatum(next_registry_data) = registry_output.datum
  expect next_registry: CIP68 = next_registry_data

  let member_asset_name = cip68.member_name(next_id)
  let reference_asset = cip68.reference_name(member_asset_name)
  let user_asset = cip68.user_name(member_asset_name)
  let member_outputs = list.filter(transaction.outputs, fn(output) {
    output.address == script_address
      && quantity_of(output.value, membership_policy, reference_asset) == 1
  })
  expect [member_output] = member_outputs
  expect InlineDatum(member_data) = member_output.datum
  expect member: CIP68 = member_data

  let minted_membership_tokens =
    tokens(transaction.mint, membership_policy) |> dict.to_pairs
  let valid_owner_token_output = list.any(transaction.outputs, fn(output) {
    quantity_of(output.value, membership_policy, user_asset) == 1
      && output.address.payment_credential == VerificationKey(owner)
  })
  let provider_paid =
    output_lovelace_to(transaction.outputs, provider_address)

  and {
    registry_kind == #"7265676973747279",
    registry.version == 1,
    list.length(registry_inputs) == 1,
    list.count(
      transaction.inputs,
      fn(input) {
        input.output.address == script_address
          && quantity_of(
            input.output.value,
            registry_policy,
            registry_token_name
          ) == 1
      },
    ) == 1,
    list.length(minted_membership_tokens) == 2,
    quantity_of(transaction.mint, membership_policy, reference_asset) == 1,
    quantity_of(transaction.mint, membership_policy, user_asset) == 1,
    rules.valid_time_window(start, end, 0),
    lower.is_inclusive,
    !upper.is_inclusive,
    list.has(transaction.extra_signatories, owner),
    next_registry == expected_registry,
    registry_output.address == script_address,
    list.length(flatten(registry_output.value)) == 2,
    lovelace_of(registry_output.value)
      >= lovelace_of(registry_input.output.value),
    list.length(member_outputs) == 1,
    member_output.address == script_address,
    list.length(flatten(member_output.value)) == 2,
    lovelace_of(member_output.value) >= rules.minimum_vault_lovelace,
    member == expected_member,
    cip68.is_matching_pair(reference_asset, user_asset),
    valid_owner_token_output,
    rules.subscription_fee_is_covered(provider_paid),
  }
}

fn valid_pair_burn(policy_id: PolicyId, transaction: Transaction) -> Bool {
  let burned = tokens(transaction.mint, policy_id) |> dict.to_pairs
  let reference_names = list.filter(burned, fn(Pair(name, quantity)) {
    bytearray.starts_with(name, cip68.prefix_100) && quantity == -1
  })
  let user_names = list.filter(burned, fn(Pair(name, quantity)) {
    bytearray.starts_with(name, cip68.prefix_222) && quantity == -1
  })
  expect [Pair(reference_name, -1)] = reference_names
  expect [Pair(user_name, -1)] = user_names
  list.length(burned) == 2
    && cip68.is_matching_pair(reference_name, user_name)
}

fn valid_top_up(
  own_input: Input,
  policy_id: PolicyId,
  transaction: Transaction,
) -> Bool {
  expect [Pair(reference_name, 1)] =
    tokens(own_input.output.value, policy_id) |> dict.to_pairs
  expect InlineDatum(input_data) = own_input.output.datum
  expect input_datum: CIP68 = input_data
  let continuing_outputs = list.filter(transaction.outputs, fn(output) {
    output.address == own_input.output.address
      && quantity_of(output.value, policy_id, reference_name) == 1
  })
  expect [continuing_output] = continuing_outputs
  expect InlineDatum(output_data) = continuing_output.datum
  expect output_datum: CIP68 = output_data
  and {
    is_member_input(own_input, policy_id),
    list.count(
      transaction.inputs,
      fn(input) { is_member_input(input, policy_id) },
    ) == 1,
    list.length(continuing_outputs) == 1,
    output_datum == input_datum,
    list.length(flatten(continuing_output.value)) == 2,
    lovelace_of(continuing_output.value) > lovelace_of(own_input.output.value),
    lovelace_of(continuing_output.value) >= rules.minimum_vault_lovelace,
    list.length(tokens(transaction.mint, policy_id) |> dict.to_pairs) == 0,
  }
}

fn valid_charge_request(
  own_input: Input,
  policy_id: PolicyId,
  transaction: Transaction,
) -> Bool {
  let credential = Script(policy_id)
  and {
    is_member_input(own_input, policy_id),
    has_zero_withdrawal(transaction, credential),
  }
}

fn valid_cancel(
  own_input: Input,
  policy_id: PolicyId,
  transaction: Transaction,
) -> Bool {
  expect [Pair(reference_name, 1)] =
    tokens(own_input.output.value, policy_id) |> dict.to_pairs
  let user_asset =
    cip68.user_name(bytearray.drop(reference_name, 4))
  let user_inputs = list.filter(transaction.inputs, fn(input) {
    quantity_of(input.output.value, policy_id, user_asset) == 1
  })
  expect [user_input] = user_inputs
  expect VerificationKey(owner) = user_input.output.address.payment_credential
  let continuing_outputs = list.filter(transaction.outputs, fn(output) {
    output.address == own_input.output.address
      && quantity_of(output.value, policy_id, reference_name) > 0
  })
  let owner_refund = output_lovelace_to_key(transaction.outputs, owner)
  and {
    is_member_input(own_input, policy_id),
    list.count(
      transaction.inputs,
      fn(input) { is_member_input(input, policy_id) },
    ) == 1,
    cip68.is_matching_pair(reference_name, user_asset),
    quantity_of(transaction.mint, policy_id, reference_name) == -1,
    quantity_of(transaction.mint, policy_id, user_asset) == -1,
    list.has(transaction.extra_signatories, owner),
    list.length(user_inputs) == 1,
    list.length(continuing_outputs) == 0,
    owner_refund >= lovelace_of(own_input.output.value),
  }
}

fn valid_batch(
  provider_address: Address,
  script_hash: PolicyId,
  credential: Credential,
  transaction: Transaction,
) -> Bool {
  expect VerificationKey(provider_key) = provider_address.payment_credential
  let member_input_count =
    count_member_inputs(transaction.inputs, script_hash)
  and {
    has_zero_withdrawal(transaction, credential),
    member_input_count > 0,
    list.length(tokens(transaction.mint, script_hash) |> dict.to_pairs) == 0,
    list.has(transaction.extra_signatories, provider_key),
    all_member_charges(
      transaction.inputs,
      script_hash,
      transaction,
    ),
    rules.batch_payment_matches(
      member_cycle_counts(transaction.inputs, script_hash),
      output_lovelace_to(transaction.outputs, provider_address),
    ),
  }
}

fn all_member_charges(
  inputs: List<Input>,
  policy_id: PolicyId,
  transaction: Transaction,
) -> Bool {
  when inputs is {
    [] -> True
    [input, ..rest] ->
      if is_member_input(input, policy_id) {
        valid_charge_transition(input, policy_id, transaction)
          && all_member_charges(rest, policy_id, transaction)
      } else {
        all_member_charges(rest, policy_id, transaction)
      }
  }
}

fn valid_charge_transition(
  own_input: Input,
  policy_id: PolicyId,
  transaction: Transaction,
) -> Bool {
  expect [Pair(reference_name, 1)] =
    tokens(own_input.output.value, policy_id) |> dict.to_pairs
  expect InlineDatum(input_data) = own_input.output.datum
  expect input_datum: CIP68 = input_data
  let member_id =
    rules.metadata_int(input_datum, #"6d656d6265725f6964")
  let paid_cycles =
    rules.metadata_int(input_datum, #"706169645f6379636c6573")
  let expected_asset =
    cip68.reference_name(cip68.member_name(member_id))
  expect Finite(lower) = transaction.validity_range.lower_bound.bound_type
  expect Finite(upper) = transaction.validity_range.upper_bound.bound_type
  let continuing_outputs = list.filter(transaction.outputs, fn(output) {
    output.address == own_input.output.address
      && quantity_of(output.value, policy_id, reference_name) == 1
  })
  expect [continuing_output] = continuing_outputs
  expect InlineDatum(output_data) = continuing_output.datum
  expect output_datum: CIP68 = output_data
  let fee = rules.fee_for_next_cycle(paid_cycles)
  and {
    is_member_input(own_input, policy_id),
    reference_name == expected_asset,
    rules.valid_charge_datum_transition(
      input_datum,
      output_datum,
      lower,
      upper,
    ),
    transaction.validity_range.lower_bound.is_inclusive,
    !transaction.validity_range.upper_bound.is_inclusive,
    list.length(continuing_outputs) == 1,
    list.length(flatten(continuing_output.value)) == 2,
    lovelace_of(continuing_output.value)
      == lovelace_of(own_input.output.value) - fee,
    lovelace_of(continuing_output.value) >= rules.minimum_vault_lovelace,
  }
}

fn is_member_input(input: Input, policy_id: PolicyId) -> Bool {
  let own_tokens = tokens(input.output.value, policy_id) |> dict.to_pairs
  list.any(own_tokens, fn(Pair(name, quantity)) {
    quantity == 1 && bytearray.starts_with(name, cip68.prefix_100)
  })
}

fn count_member_inputs(inputs: List<Input>, policy_id: PolicyId) -> Int {
  list.count(inputs, fn(input) { is_member_input(input, policy_id) })
}

fn member_cycle_counts(inputs: List<Input>, policy_id: PolicyId) -> List<Int> {
  when inputs is {
    [] -> []
    [input, ..rest] ->
      if is_member_input(input, policy_id) {
        expect InlineDatum(input_data) = input.output.datum
        expect datum: CIP68 = input_data
        let cycles =
          rules.metadata_int(datum, #"706169645f6379636c6573")
        [cycles, ..member_cycle_counts(rest, policy_id)]
      } else {
        member_cycle_counts(rest, policy_id)
      }
  }
}

fn has_zero_withdrawal(
  transaction: Transaction,
  credential: Credential,
) -> Bool {
  list.any(transaction.withdrawals, fn(Pair(withdrawal_credential, amount)) {
    withdrawal_credential == credential && amount == 0
  })
}

fn output_lovelace_to(outputs: List<Output>, recipient: Address) -> Int {
  when outputs is {
    [] -> 0
    [output, ..rest] ->
      (if output.address == recipient { lovelace_of(output.value) } else { 0 })
        + output_lovelace_to(rest, recipient)
  }
}

fn output_lovelace_to_key(
  outputs: List<Output>,
  recipient: VerificationKeyHash,
) -> Int {
  when outputs is {
    [] -> 0
    [output, ..rest] ->
      (if output.address.payment_credential == VerificationKey(recipient) {
        lovelace_of(output.value)
      } else {
        0
      }) + output_lovelace_to_key(rest, recipient)
  }
}
