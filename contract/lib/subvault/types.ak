use aiken/crypto.{VerificationKeyHash}
use cardano/transaction.{OutputReference}

pub type CIP68 {
  CIP68 {
    metadata: Pairs<Data, Data>,
    version: Int,
  }
}

pub type VaultRedeemer {
  Subscribe { owner: VerificationKeyHash }
  TopUp
  Charge
  Cancel
}

pub type MintRedeemer {
  MintPair { owner: VerificationKeyHash }
  BurnPair
}

pub type RegistryMintRedeemer {
  MintRegistry { seed: OutputReference }
}

pub type BatchRedeemer {
  BatchCollect
}
