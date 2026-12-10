"use client";

import { useEffect, useMemo, useState } from "react";

type WalletApi = {
  getChangeAddress: () => Promise<string>;
  getNetworkId: () => Promise<number>;
};

type Cip30Wallet = {
  name?: string;
  icon?: string;
  enable: () => Promise<WalletApi>;
};

declare global {
  interface Window {
    cardano?: Record<string, Cip30Wallet | undefined>;
  }
}

type VaultStatus = "active" | "due" | "insufficient";
type Vault = {
  id: number;
  owner: string;
  tier: "Bronze" | "Silver" | "Gold";
  cycles: number;
  balance: number;
  status: VaultStatus;
  nextCharge: string;
};

type Dialog = "subscribe" | "topup" | "cancel" | null;
type IconName =
  | "grid"
  | "card"
  | "activity"
  | "settings"
  | "help"
  | "arrow"
  | "chevron"
  | "wallet"
  | "plus"
  | "clock"
  | "shield"
  | "bolt"
  | "more"
  | "check"
  | "close"
  | "external"
  | "users"
  | "coins"
  | "layers"
  | "spark";

const initialVaults: Vault[] = [
  { id: 8, owner: "addr_test1q...8k2m", tier: "Gold", cycles: 8, balance: 42, status: "due", nextCharge: "Now" },
  { id: 7, owner: "addr_test1q...3p9x", tier: "Silver", cycles: 4, balance: 18.5, status: "active", nextCharge: "in 04:32" },
  { id: 6, owner: "addr_test1q...0f1a", tier: "Bronze", cycles: 2, balance: 15, status: "insufficient", nextCharge: "3 min ago" },
  { id: 5, owner: "addr_test1q...5c7d", tier: "Gold", cycles: 11, balance: 31, status: "due", nextCharge: "12 min ago" },
  { id: 4, owner: "addr_test1q...9v2n", tier: "Silver", cycles: 3, balance: 26, status: "active", nextCharge: "in 18:06" },
];

const tierPrice = (tier: Vault["tier"]) =>
  tier === "Gold" ? 8 : tier === "Silver" ? 9 : 10;

function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<IconName, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    card: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3" /></>,
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.2 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.2a7 7 0 0 1 0 1.8Z" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.2 1.8c-1.2 1.1-1.8 1.4-1.8 3M12 17h.01" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 8V6a2 2 0 0 1 2-2h13M16 14h5" /><circle cx="16" cy="14" r=".7" fill="currentColor" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    bolt: <path d="m13 2-3 9h7L11 22l2-9H6l7-11Z" />,
    more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    external: <><path d="M14 3h7v7M10 14 21 3" /><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6" /></>,
    coins: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></>,
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 15l1 2.5 2.5 1-2.5 1L19 22l-1-2.5-2.5-1 2.5-1L19 15Z" /></>,
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function Ada({ amount, className = "" }: { amount: string | number; className?: string }) {
  return <span className={`ada ${className}`}><span className="ada-mark">₳</span>{amount}</span>;
}

function tierForCycles(cycles: number): Vault["tier"] {
  return cycles >= 6 ? "Gold" : cycles >= 3 ? "Silver" : "Bronze";
}

export default function SubvaultApp() {
  const [section, setSection] = useState<"member" | "provider">("member");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [walletList, setWalletList] = useState<[string, Cip30Wallet][]>([]);
  const [showWalletMenu, setShowWalletMenu] = useState(false);
  const [walletAddress, setWalletAddress] = useState("");
  const [walletName, setWalletName] = useState("");
  const [walletNetwork, setWalletNetwork] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"all" | "due" | "insufficient">("all");
  const [search, setSearch] = useState("");
  const [vaults, setVaults] = useState(initialVaults);
  const [budget, setBudget] = useState("30");
  const [topupAmount, setTopupAmount] = useState("10");
  const [seconds, setSeconds] = useState(272);

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const visibleVaults = useMemo(
    () => vaults.filter((vault) => {
      const matchesFilter = filter === "all" || vault.status === filter;
      const query = search.trim().toLowerCase();
      const matchesSearch = !query || `member ${vault.id} ${vault.owner}`.toLowerCase().includes(query);
      return matchesFilter && matchesSearch;
    }),
    [filter, search, vaults],
  );
  const eligibleCount = vaults.filter((vault) => vault.status === "due" && vault.balance >= tierPrice(vault.tier) + 1).length;
  const countdown = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  function openWalletSelection() {
    const providers = Object.entries(window.cardano ?? {}).filter(
      (entry): entry is [string, Cip30Wallet] =>
        Boolean(entry[1] && typeof entry[1].enable === "function"),
    );
    if (providers.length === 0) {
      setNotice("Không tìm thấy ví CIP-30. Hãy cài ví Cardano và chọn mạng Preprod.");
      return;
    }
    setWalletList(providers);
    setShowWalletMenu(true);
  }

  async function connectWallet(key: string, wallet: Cip30Wallet) {
    setConnecting(true);
    setNotice("");
    try {
      const api = await wallet.enable();
      const [address, network] = await Promise.all([api.getChangeAddress(), api.getNetworkId()]);
      setWalletAddress(address);
      setWalletName(wallet.name || key);
      setWalletNetwork(network);
      setShowWalletMenu(false);
    } catch (error) {
      setNotice(error instanceof Error ? `Không thể kết nối ví: ${error.message}` : "Không thể kết nối ví CIP-30.");
    } finally {
      setConnecting(false);
    }
  }

  function runDemo(action: string, update?: () => void) {
    if (busy) return;
    setBusy(true);
    window.setTimeout(() => {
      update?.();
      setBusy(false);
      setDialog(null);
      setNotice(`${action} — đã cập nhật dữ liệu demo trên trình duyệt. Chưa gửi giao dịch lên blockchain.`);
    }, 350);
  }

  function collectVault(id: number) {
    setVaults((current) => current.map((vault) => {
      if (vault.id !== id || vault.status !== "due") return vault;
      const cycles = vault.cycles + 1;
      return { ...vault, cycles, tier: tierForCycles(cycles), balance: Number((vault.balance - tierPrice(vault.tier)).toFixed(2)), status: "active", nextCharge: "in 10:00" };
    }));
    runDemo(`Đã mô phỏng thu phí Member #${id}`);
  }

  function collectBatch() {
    setVaults((current) => current.map((vault) => {
      if (vault.status !== "due" || vault.balance < tierPrice(vault.tier) + 1) return vault;
      const cycles = vault.cycles + 1;
      return { ...vault, cycles, tier: tierForCycles(cycles), balance: Number((vault.balance - tierPrice(vault.tier)).toFixed(2)), status: "active", nextCharge: "in 10:00" };
    }));
    runDemo(`Đã mô phỏng thu gộp ${eligibleCount} gói`);
  }

  const isPreprod = walletNetwork === 0;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Subvault home">
          <span className="brand-mark"><span /></span>
          <span>subvault<span className="brand-period">.</span></span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={`nav-item ${section === "member" ? "selected" : ""}`} onClick={() => setSection("member")}>
            <Icon name="grid" /><span>Member portal</span>
          </button>
          <button className={`nav-item ${section === "provider" ? "selected" : ""}`} onClick={() => setSection("provider")}>
            <Icon name="layers" /><span>Provider dashboard</span><span className="nav-count">5</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="network-card"><span className="network-dot" /><span><b>Cardano Preprod</b><small>Test network</small></span><Icon name="chevron" size={15} /></div>
          <div className="side-divider" />
          <button className="nav-item muted"><Icon name="help" /><span>Documentation</span><Icon name="external" size={14} /></button>
          <button className="nav-item muted"><Icon name="settings" /><span>Settings</span></button>
          <div className="profile-row"><div className="avatar">S</div><span className="profile-copy"><b>Subvault demo</b><small>Preprod workspace</small></span><Icon name="more" size={17} /></div>
        </div>
      </aside>

      <section className="main-column">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><Icon name="chevron" size={14} /><b>{section === "member" ? "Member portal" : "Provider dashboard"}</b></div>
          <div className="topbar-right">
            <span className={`network-pill ${walletAddress && !isPreprod ? "network-warning" : ""}`}><span className="network-dot" />{walletAddress ? (isPreprod ? "Preprod" : "Wrong network") : "Preprod"}</span>
            <button className={`wallet-button ${walletAddress ? "wallet-connected" : ""}`} onClick={() => walletAddress ? setNotice("Ví đang kết nối: " + walletAddress) : showWalletMenu ? setShowWalletMenu(false) : openWalletSelection()}>
              <Icon name="wallet" size={16} />{walletAddress ? `${walletName} · ${walletAddress.slice(0, 7)}…${walletAddress.slice(-5)}` : "Connect wallet"}
            </button>
            {!walletAddress && showWalletMenu && walletList.length > 0 && (
              <div className="wallet-menu">
                <span className="wallet-menu-label">Chọn ví CIP-30</span>
                {walletList.map(([key, wallet]) => <button key={key} onClick={() => connectWallet(key, wallet)} disabled={connecting}><span className="wallet-option-icon">{(wallet.name || key).slice(0, 1).toUpperCase()}</span><span>{wallet.name || key}</span>{connecting ? "Đang kết nối…" : <Icon name="chevron" size={14} />}</button>)}
              </div>
            )}
          </div>
        </header>

        <div className="content">
          {notice && <div className="notice" role="status"><Icon name="activity" size={16} /><span>{notice}</span><button aria-label="Đóng thông báo" onClick={() => setNotice("")}><Icon name="close" size={15} /></button></div>}
          <div className="page-intro">
            <div><div className="eyebrow"><span className="eyebrow-dot" />SUBVAULT PROTOCOL <span className="intro-separator">/</span> {section === "member" ? "MEMBERSHIP" : "OPERATIONS"}</div><h1>{section === "member" ? "Your membership" : "Provider dashboard"}</h1><p>{section === "member" ? "One small deposit. Your membership, always on." : "A real-time view of every subscription vault."}</p></div>
            {section === "member" ? <button className="button button-primary" onClick={() => setDialog("subscribe")}><Icon name="plus" size={16} />Subscribe to a plan</button> : <button className="button button-primary" disabled={busy || eligibleCount === 0} onClick={collectBatch}><Icon name="bolt" size={16} />Collect eligible <span className="button-count">{eligibleCount}</span></button>}
          </div>

          {section === "member" ? (
            <>
              {!walletAddress && <div className="demo-banner"><span className="demo-banner-icon"><Icon name="spark" size={17} /></span><span><b>Preview mode</b><span>Connect a Preprod wallet to view your on-chain membership. Sample data is shown below.</span></span><button onClick={() => walletList.length ? setNotice("Chọn ví từ nút Connect wallet ở góc trên.") : setNotice("Cài Nami, Lace, Eternl hoặc ví CIP-30 khác và chọn mạng Preprod.")}>How it works <Icon name="arrow" size={14} /></button></div>}
              <div className="member-grid">
                <article className="member-card">
                  <div className="member-card-top"><span className="member-chip"><span className="chip-dot" />ACTIVE MEMBERSHIP</span><span className="member-number">№ 008</span></div>
                  <div className="membership-emblem"><span className="emblem-ring"><span className="emblem-inner">S</span></span><span className="emblem-orbit orbit-one" /><span className="emblem-orbit orbit-two" /></div>
                  <div className="member-card-title">The Founders Club</div><div className="member-card-tier"><span className="tier-gem">✦</span> GOLD MEMBER</div>
                  <div className="member-card-bottom"><span>SUBVAULT MEMBERSHIP</span><span>CIP-68 · 222</span></div>
                </article>
                <article className="balance-panel">
                  <div className="panel-heading"><div><span className="panel-kicker">VAULT BALANCE</span><h2>Subscription vault</h2></div><button className="icon-button" aria-label="More balance options" onClick={() => setNotice("Thông tin Vault demo: Member #8 · 42 ADA.")}><Icon name="more" /></button></div>
                  <div className="balance-amount"><Ada amount="42.00" /><span className="balance-usd">≈ $18.48 USD</span></div>
                  <div className="balance-track"><span /></div>
                  <div className="balance-foot"><span>~5 Gold cycles remaining</span><button className="text-button" onClick={() => setDialog("topup")}><Icon name="plus" size={14} />Add funds</button></div>
                  <div className="balance-divider" />
                  <div className="next-charge"><span className="next-charge-icon"><Icon name="clock" size={17} /></span><span className="next-charge-copy"><b>Next charge in</b><small>Gold plan · 8 ADA per cycle</small></span><span className="countdown">{countdown}</span></div>
                </article>
              </div>
              <div className="metric-grid">
                <div className="metric-card"><span className="metric-icon purple"><Icon name="activity" /></span><span className="metric-label">PAID CYCLES</span><div className="metric-value">08 <span>cycles</span></div><div className="metric-note">Since your membership began</div></div>
                <div className="metric-card"><span className="metric-icon green"><Icon name="spark" /></span><span className="metric-label">MEMBER TIER</span><div className="metric-value">Gold <span className="discount-tag">−20%</span></div><div className="metric-note">You save 2 ADA every cycle</div></div>
                <div className="metric-card"><span className="metric-icon blue"><Icon name="shield" /></span><span className="metric-label">MEMBERSHIP NFT</span><div className="metric-value">#008 <span>CIP-68</span></div><div className="metric-note">Your membership, owned by you</div></div>
              </div>
              <section className="section-card">
                <div className="section-head"><div><h2>Recent activity</h2><p>Your latest membership events</p></div><button className="subtle-button" onClick={() => setNotice("Đang hiển thị lịch sử hoạt động mẫu.")}>View all <Icon name="arrow" size={14} /></button></div>
                <div className="activity-list">
                  <div className="activity-row"><span className="activity-symbol charge"><Icon name="bolt" size={15} /></span><span className="activity-detail"><b>Monthly charge</b><small>Gold member rate · Cycle 8</small></span><span className="activity-date">Today, 09:42</span><span className="activity-amount">−8.00 ₳</span><span className="activity-status complete"><Icon name="check" size={12} />Complete</span></div>
                  <div className="activity-row"><span className="activity-symbol deposit"><Icon name="plus" size={15} /></span><span className="activity-detail"><b>Vault top-up</b><small>Added to subscription balance</small></span><span className="activity-date">May 24, 2025</span><span className="activity-amount positive">+20.00 ₳</span><span className="activity-status complete"><Icon name="check" size={12} />Complete</span></div>
                  <div className="activity-row"><span className="activity-symbol tier"><Icon name="spark" size={15} /></span><span className="activity-detail"><b>Tier upgraded</b><small>Silver → Gold · Cycle 6</small></span><span className="activity-date">May 14, 2025</span><span className="activity-amount">−8.00 ₳</span><span className="activity-status complete"><Icon name="check" size={12} />Complete</span></div>
                </div>
              </section>
              <div className="footnote"><Icon name="shield" size={14} /> Your funds stay in a Cardano smart contract. Only you can cancel and withdraw the unused balance.</div>
            </>
          ) : (
            <>
              <div className="stats-grid">
                <div className="stat-card"><span className="stat-label">TOTAL SUBSCRIPTIONS</span><div className="stat-value">{vaults.length}<span className="stat-trend"><Icon name="users" size={13} /> +2 this week</span></div><span className="stat-sub">Across all membership tiers</span></div>
                <div className="stat-card"><span className="stat-label">READY TO COLLECT</span><div className="stat-value">{eligibleCount}<span className="stat-trend neutral"><Icon name="clock" size={13} /> of {vaults.length} vaults</span></div><span className="stat-sub">Due and above minimum balance</span></div>
                <div className="stat-card"><span className="stat-label">TOTAL VAULTED</span><div className="stat-value"><Ada amount={vaults.reduce((sum, item) => sum + item.balance, 0).toFixed(1)} /></div><span className="stat-sub">Prepaid member funds</span></div>
                <div className="stat-card"><span className="stat-label">COLLECTED THIS MONTH</span><div className="stat-value"><Ada amount="248" /><span className="stat-trend"><Icon name="activity" size={13} /> +12.4%</span></div><span className="stat-sub">Across 31 successful charges</span></div>
              </div>
              <section className="section-card provider-card">
                <div className="section-head provider-section-head"><div><h2>Subscription vaults <span className="table-count">{vaults.length}</span></h2><p>Each charge processes exactly one cycle, even if overdue.</p></div><div className="table-tools"><label className="search-box"><span>⌕</span><input aria-label="Search members" placeholder="Search members" value={search} onChange={(event) => setSearch(event.target.value)} /></label><button className="filter-button" onClick={() => setFilter(filter === "all" ? "due" : filter === "due" ? "insufficient" : "all")}><Icon name="activity" size={15} />{filter === "all" ? "All status" : filter === "due" ? "Due only" : "Needs funds"}<span className="filter-chevron">⌄</span></button></div></div>
                <div className="vault-table-wrap"><table className="vault-table"><thead><tr><th>MEMBER</th><th>TIER</th><th>PAID CYCLES</th><th>VAULT BALANCE</th><th>STATUS</th><th>NEXT CHARGE</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
                  {visibleVaults.map((vault) => <tr key={vault.id}><td><span className="member-id"><span className="table-avatar">{String(vault.id).padStart(2, "0")}</span><span><b>Member #{vault.id}</b><small>{vault.owner}</small></span></span></td><td><span className={`tier-label ${vault.tier.toLowerCase()}`}><span />{vault.tier}</span></td><td>{String(vault.cycles).padStart(2, "0")} <span className="muted-cell">cycles</span></td><td><b className="balance-cell">{vault.balance.toFixed(2)} ₳</b><small className="min-utxo-note">Min. reserve 1.00 ₳</small></td><td><span className={`status-label ${vault.status}`}>{vault.status === "active" ? <><span className="status-dot" />Active</> : vault.status === "due" ? <><span className="status-dot" />Due · funded</> : <><span className="status-dot" />Due · low balance</>}</span></td><td className={vault.status === "active" ? "next-time" : "late-time"}>{vault.nextCharge}</td><td><button className="row-action" disabled={busy || vault.status !== "due"} onClick={() => collectVault(vault.id)}>{vault.status === "due" ? "Collect" : <Icon name="more" size={16} />}</button></td></tr>)}
                  {visibleVaults.length === 0 && <tr><td className="empty-row" colSpan={7}>No subscriptions match this filter.</td></tr>}
                </tbody></table></div>
                <div className="table-footer"><span>Showing <b>{visibleVaults.length}</b> of {vaults.length} subscriptions</span><span>Min. continuing output includes 1.00 ₳ reserve <Icon name="help" size={14} /></span></div>
              </section>
              <div className="footnote"><Icon name="shield" size={14} /> Collection buttons are disabled for underfunded vaults. Fees shown exclude transaction costs.</div>
            </>
          )}
          <footer className="page-footer"><span>Subvault protocol <span>·</span> Built on Cardano</span><span><span className="footer-status" />Contracts not connected <span>·</span> Preprod demo</span></footer>
        </div>
      </section>

      {dialog && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDialog(null); }}>
        <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
          <button className="dialog-close" aria-label="Close dialog" disabled={busy} onClick={() => setDialog(null)}><Icon name="close" size={18} /></button>
          <span className="dialog-icon"><Icon name={dialog === "cancel" ? "shield" : dialog === "topup" ? "plus" : "spark"} size={20} /></span>
          <span className="panel-kicker">{dialog === "cancel" ? "MEMBERSHIP SETTINGS" : "THE FOUNDERS CLUB"}</span>
          <h2 id="dialog-title">{dialog === "subscribe" ? "Start your membership" : dialog === "topup" ? "Add funds to your vault" : "Cancel membership?"}</h2>
          <p className="dialog-description">{dialog === "subscribe" ? "Pay your first cycle now, then preload your vault for future automatic charges." : dialog === "topup" ? "Top-ups keep your membership active. Any wallet can add funds to a vault." : "Your remaining 42 ADA will be returned to your connected wallet. Both membership NFTs will be burned."}</p>
          {dialog !== "cancel" ? <label className="form-field"><span>{dialog === "subscribe" ? "Prepaid vault budget" : "Amount to add"} <small>(ADA)</small></span><span className="input-wrap"><input inputMode="decimal" value={dialog === "subscribe" ? budget : topupAmount} onChange={(event) => dialog === "subscribe" ? setBudget(event.target.value) : setTopupAmount(event.target.value)} /><span>₳</span></span></label> : <div className="cancel-summary"><span>Refund to your wallet</span><b>42.00 ₳</b></div>}
          {dialog === "subscribe" && <div className="fee-summary"><span>First cycle fee <b>10.00 ₳</b></span><span>Prepaid balance <b>{Math.max(0, Number(budget || 0) - 10).toFixed(2)} ₳</b></span><span>First charge due <b>in 10 minutes</b></span></div>}
          {dialog === "topup" && <div className="fee-summary"><span>Vault balance after top-up <b>{(42 + (Number(topupAmount) || 0)).toFixed(2)} ₳</b></span><span>No change to your current plan or tier.</span></div>}
          {dialog === "cancel" && <div className="warning-box"><Icon name="help" size={15} /><span>This action is irreversible. The subscription will stop immediately.</span></div>}
          <div className="dialog-actions"><button className="button button-quiet" disabled={busy} onClick={() => setDialog(null)}>Go back</button><button className={`button ${dialog === "cancel" ? "button-danger" : "button-primary"}`} disabled={busy || (dialog !== "cancel" && (!Number(dialog === "subscribe" ? budget : topupAmount) || Number(dialog === "subscribe" ? budget : topupAmount) <= (dialog === "subscribe" ? 10 : 0)))} onClick={() => runDemo(dialog === "subscribe" ? "Đăng ký thành công" : dialog === "topup" ? "Nạp tiền thành công" : "Đã hủy gói")}>{busy ? "Processing…" : dialog === "subscribe" ? "Subscribe · 10 ₳ now" : dialog === "topup" ? "Add funds" : "Cancel membership"}</button></div>
          <div className="demo-disclaimer"><Icon name="activity" size={13} /> Demo interaction only · no transaction submitted</div>
        </section>
      </div>}
    </main>
  );
}
