use aiken/primitive/bytearray
use aiken/primitive/int
use aiken/primitive/string

pub const prefix_100: ByteArray = #"000643b0"
pub const prefix_222: ByteArray = #"000de140"

pub fn member_name(member_id: Int) -> ByteArray {
  bytearray.concat(
    #"4d656d6265722023",
    string.to_bytearray(int.to_string(member_id)),
  )
}

pub fn reference_name(name: ByteArray) -> ByteArray {
  bytearray.concat(prefix_100, name)
}

pub fn user_name(name: ByteArray) -> ByteArray {
  bytearray.concat(prefix_222, name)
}

pub fn is_matching_pair(reference: ByteArray, user: ByteArray) -> Bool {
  and {
    bytearray.starts_with(reference, prefix_100),
    bytearray.starts_with(user, prefix_222),
    bytearray.drop(reference, 4) == bytearray.drop(user, 4),
  }
}

test cip68_labels_use_standard_prefixes() {
  reference_name(#"4d656d626572202331")
    == #"000643b04d656d626572202331"
    && user_name(#"4d656d626572202331")
      == #"000de1404d656d626572202331"
}

test cip68_pair_requires_equal_suffixes() {
  is_matching_pair(
    reference_name(member_name(1)),
    user_name(member_name(1)),
  )
    && !is_matching_pair(
      reference_name(member_name(1)),
      user_name(member_name(2)),
    )
}
