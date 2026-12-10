import type { BrowserWallet, IFetcher, UTxO } from "@meshsdk/core";
import { MeshTxBuilder } from "@meshsdk/transaction";
import {
  getDeployment,
  getProvider,
  type Deployment,
} from "../../lib/cardano/config";
import {
  fetchVaults,
  getWalletMemberVaults,
  type VaultRecord,
} from "../../lib/cardano/subscriptions";

export class SubvaultAdapter {
  protected readonly wallet: BrowserWallet;
  protected meshTxBuilder!: MeshTxBuilder;

  public fetcher: IFetcher;
  public deployment!: Deployment;
  public spendAddress = "";
  public policyId = "";

  constructor({ wallet }: { wallet: BrowserWallet }) {
    this.wallet = wallet;
    this.fetcher = getProvider();
  }

  public initialize = async (): Promise<void> => {
    this.deployment = await getDeployment();
    this.spendAddress = this.deployment.scriptAddress;
    this.policyId = this.deployment.subscriptionHash;
    this.meshTxBuilder = new MeshTxBuilder({
      fetcher: this.fetcher,
      evaluator: getProvider(),
      network: "preprod",
    });
  };

  public getVaults = (): Promise<{ initialized: boolean; vaults: VaultRecord[] }> =>
    fetchVaults();

  public getWalletVaults = (): Promise<VaultRecord[]> =>
    getWalletMemberVaults(this.wallet);

  protected getWalletForTx = async () => {
    const [utxos, collateralUtxos, walletAddress] = await Promise.all([
      this.wallet.getUtxos(),
      this.wallet.getCollateral(),
      this.wallet.getChangeAddress(),
    ]);
    if (!utxos?.length) throw new Error("No UTxOs found in the connected wallet.");
    if (!collateralUtxos?.[0]) {
      throw new Error("A pure-ADA collateral UTxO is required.");
    }
    if (!walletAddress) throw new Error("The connected wallet has no change address.");
    return {
      utxos,
      collateral: collateralUtxos[0],
      walletAddress,
    };
  };

  protected getAddressUTXOAsset = async (
    address: string,
    unit: string,
  ): Promise<UTxO | undefined> => {
    const utxos = await this.fetcher.fetchAddressUTxOs(address, unit);
    return utxos.at(-1);
  };
}
