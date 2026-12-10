use aiken/collection/list
use subvault/cip68
use subvault/types.{CIP68}
use cardano/transaction.{OutputReference}

pub const cycle_milliseconds = 600_000
pub const maximum_validity_window = 120_000
pub const base_fee_lovelace = 10_000_000
pub const silver_fee_lovelace = 9_000_000
pub const gold_fee_lovelace = 8_000_000
pub const minimum_vault_lovelace = 2_000_000

const kind_key = #"6b696e64"
const member_kind = #"6d656d626572"
const id_key = #"6d656d6265725f6964"
const cycles_key = #"706169645f6379636c6573"
const next_charge_key = #"6e6578745f6368617267655f6174"
const tier_key = #"74696572"
const discount_key = #"646973636f756e745f70657263656e74"
const owner_key = #"6f776e6572"
const name_key = #"6e616d65"
const image_key = #"696d616765"
const registry_kind = #"7265676973747279"
const next_id_key = #"6e6578745f6964"

pub fn fee_for_next_cycle(paid_cycles: Int) -> Int {
  let next_cycle = paid_cycles + 1
  if next_cycle <= 2 {
    base_fee_lovelace
  } else if next_cycle <= 5 {
    silver_fee_lovelace
  } else {
    gold_fee_lovelace
  }
}

pub fn tier_for_cycles(paid_cycles: Int) -> ByteArray {
  if paid_cycles >= 6 {
    #"476f6c64"
  } else if paid_cycles >= 3 {
    #"53696c766572"
  } else {
    #"42726f6e7a65"
  }
}

pub fn discount_for_cycles(paid_cycles: Int) -> Int {
  if paid_cycles >= 6 {
    20
  } else if paid_cycles >= 3 {
    10
  } else {
    0
  }
}

pub fn valid_time_window(lower: Int, upper: Int, not_before: Int) -> Bool {
  and {
    lower >= not_before,
    upper > lower,
    upper - lower <= maximum_validity_window,
  }
}

pub fn next_due_time(upper: Int) -> Int {
  upper + cycle_milliseconds
}

pub fn metadata_value(metadata: CIP68, key: ByteArray) -> Data {
  let data_key: Data = key
  expect Some(Pair(_, value)) =
    metadata.metadata
      |> list.find(fn(Pair(item_key, _)) { item_key == data_key })
  value
}

pub fn metadata_int(metadata: CIP68, key: ByteArray) -> Int {
  expect value: Int = metadata_value(metadata, key)
  value
}

pub fn metadata_bytes(metadata: CIP68, key: ByteArray) -> ByteArray {
  expect value: ByteArray = metadata_value(metadata, key)
  value
}

fn set_metadata(metadata: CIP68, key: ByteArray, value: Data) -> CIP68 {
  let data_key: Data = key
  let kept = list.filter(metadata.metadata, fn(Pair(item_key, _)) {
    item_key != data_key
  })
  CIP68 {
    metadata: list.concat(kept, [Pair(data_key, value)]),
    version: metadata.version,
  }
}

pub fn registry_metadata(next_id: Int, seed: OutputReference) -> CIP68 {
  let kind: Data = registry_kind
  let next: Data = next_id
  let seed_transaction_id: Data = seed.transaction_id
  let seed_output_index: Data = seed.output_index
  let kind_data: Data = kind_key
  let next_id_data: Data = next_id_key
  let seed_transaction_id_data: Data = #"736565645f74785f68617368"
  let seed_output_index_data: Data = #"736565645f6f75747075745f696e646578"
  CIP68 {
    metadata: [
      Pair(kind_data, kind),
      Pair(next_id_data, next),
      Pair(seed_transaction_id_data, seed_transaction_id),
      Pair(seed_output_index_data, seed_output_index),
    ],
    version: 1,
  }
}

test registry_metadata_persists_seed_reference() {
  let seed = OutputReference {
    transaction_id: #"abcdef",
    output_index: 7,
  }
  let registry = registry_metadata(1, seed)
  metadata_bytes(registry, #"736565645f74785f68617368")
    == seed.transaction_id
    && metadata_int(registry, #"736565645f6f75747075745f696e646578")
      == seed.output_index
}

pub fn member_metadata(
  member_id: Int,
  paid_cycles: Int,
  next_charge_at: Int,
  owner: Data,
) -> CIP68 {
  let kind: Data = member_kind
  let id: Data = member_id
  let cycles: Data = paid_cycles
  let due: Data = next_charge_at
  let tier: Data = tier_for_cycles(paid_cycles)
  let discount: Data = discount_for_cycles(paid_cycles)
  let name: Data = cip68.member_name(member_id)
  let image: Data = #"697066733a2f2f7375627661756c742d6d656d626572"
  let kind_data: Data = kind_key
  let id_data: Data = id_key
  let cycles_data: Data = cycles_key
  let next_charge_data: Data = next_charge_key
  let tier_data: Data = tier_key
  let discount_data: Data = discount_key
  let owner_data: Data = owner_key
  let name_data: Data = name_key
  let image_data: Data = image_key
  CIP68 {
    metadata: [
      Pair(kind_data, kind),
      Pair(id_data, id),
      Pair(cycles_data, cycles),
      Pair(next_charge_data, due),
      Pair(tier_data, tier),
      Pair(discount_data, discount),
      Pair(owner_data, owner),
      Pair(name_data, name),
      Pair(image_data, image),
    ],
    version: 1,
  }
}

pub fn update_after_charge(
  metadata: CIP68,
  paid_cycles: Int,
  next_charge_at: Int,
) -> CIP68 {
  let updated = set_metadata(metadata, cycles_key, paid_cycles)
  let updated = set_metadata(updated, next_charge_key, next_charge_at)
  let updated = set_metadata(updated, tier_key, tier_for_cycles(paid_cycles))
  set_metadata(updated, discount_key, discount_for_cycles(paid_cycles))
}

pub fn valid_charge_datum_transition(
  current: CIP68,
  next: CIP68,
  lower: Int,
  upper: Int,
) -> Bool {
  let paid_cycles =
    metadata_int(current, cycles_key)
  let due_at =
    metadata_int(current, next_charge_key)
  and {
    valid_time_window(lower, upper, due_at),
    next == update_after_charge(
      current,
      paid_cycles + 1,
      next_due_time(upper),
    ),
  }
}

pub fn batch_payment_matches(cycle_counts: List<Int>, provider_paid: Int) -> Bool {
  let expected = sum_fees(cycle_counts)
  expected > 0 && provider_paid == expected
}

pub fn subscription_fee_is_covered(provider_paid: Int) -> Bool {
  provider_paid >= base_fee_lovelace
}

fn sum_fees(cycle_counts: List<Int>) -> Int {
  when cycle_counts is {
    [] -> 0
    [paid_cycles, ..rest] ->
      fee_for_next_cycle(paid_cycles) + sum_fees(rest)
  }
}

test first_subscription_charge_is_bronze_price() {
  fee_for_next_cycle(1) == 10_000_000
}

test third_paid_cycle_uses_silver_price() {
  fee_for_next_cycle(2) == 9_000_000
}

test sixth_paid_cycle_uses_gold_price() {
  fee_for_next_cycle(5) == 8_000_000
}

test bronze_tier_covers_first_two_cycles() {
  tier_for_cycles(1) == #"42726f6e7a65"
    && tier_for_cycles(2) == #"42726f6e7a65"
}

test silver_tier_covers_cycles_three_to_five() {
  tier_for_cycles(3) == #"53696c766572"
    && tier_for_cycles(5) == #"53696c766572"
}

test gold_tier_starts_at_cycle_six() {
  tier_for_cycles(6) == #"476f6c64"
}

test discounts_match_membership_tiers() {
  discount_for_cycles(1) == 0
    && discount_for_cycles(2) == 0
    && discount_for_cycles(3) == 10
    && discount_for_cycles(5) == 10
    && discount_for_cycles(6) == 20
}

test validity_window_accepts_due_boundary() {
  valid_time_window(600_000, 660_000, 600_000)
}

test validity_window_rejects_early_charge() {
  !valid_time_window(599_999, 660_000, 600_000)
}

test validity_window_rejects_unbounded_or_wide_intervals() {
  !valid_time_window(600_000, 720_001, 600_000)
    && !valid_time_window(600_000, 600_000, 600_000)
}

test next_charge_slides_from_the_actual_charge_window() {
  next_due_time(660_000) == 1_260_000
}

test batch_requires_exact_aggregate_payment() {
  batch_payment_matches([1, 3, 6], 27_000_000)
}

test batch_rejects_underpayment_and_double_satisfaction() {
  !batch_payment_matches([1, 3, 6], 26_000_000)
    && !batch_payment_matches([1, 3, 6], 10_000_000)
}

test subscription_fee_accepts_provider_wallet_as_subscriber() {
  subscription_fee_is_covered(base_fee_lovelace)
    && subscription_fee_is_covered(base_fee_lovelace + 2_000_000)
    && !subscription_fee_is_covered(base_fee_lovelace - 1)
}

test charge_datum_changes_once_and_preserves_member_identity() {
  let owner: Data = #"001122"
  let current = member_metadata(12, 2, 600_000, owner)
  let next = update_after_charge(current, 3, 1_260_000)
  valid_charge_datum_transition(current, next, 600_000, 660_000)
    && metadata_int(next, cycles_key) == 3
    && metadata_bytes(next, tier_key) == #"53696c766572"
    && metadata_value(next, owner_key) == owner
}

test charge_datum_rejects_late_or_tampered_state() {
  let owner: Data = #"001122"
  let current = member_metadata(12, 2, 600_000, owner)
  let correct = update_after_charge(current, 3, 1_260_000)
  let skipped_cycle = update_after_charge(current, 4, 1_260_000)
  let wrong_due = update_after_charge(current, 3, 1_860_000)
  !valid_charge_datum_transition(current, correct, 599_999, 660_000)
    && !valid_charge_datum_transition(current, skipped_cycle, 600_000, 660_000)
    && !valid_charge_datum_transition(current, wrong_due, 600_000, 660_000)
}

test charge_datum_rejects_tampered_discount() {
  let owner: Data = #"001122"
  let current = member_metadata(12, 2, 600_000, owner)
  let correct = update_after_charge(current, 3, 1_260_000)
  let discount: Data = 0
  let wrong_discount = set_metadata(correct, discount_key, discount)
  !valid_charge_datum_transition(current, wrong_discount, 600_000, 660_000)
}
