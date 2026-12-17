import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BadgeDollarSign,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Coins,
  Download,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from "lucide-react";

const money = (value) => Number(value || 0).toLocaleString("en-IN");
const csvCell = (value) => {
  const text = String(value ?? "");
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
};

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "teams", label: "Teams & squads", icon: Users },
  { id: "setup", label: "Auction setup", icon: Settings },
];

const teamNavItems = [
  { id: "team-dashboard", label: "My squad", icon: Users },
  { id: "team-auction", label: "Auction players", icon: ClipboardList },
];

const squadRoles = [
  { role: "Batter", label: "Batters" },
  { role: "Wicketkeeper", label: "Wicketkeepers" },
  { role: "All-rounder", label: "All-rounders" },
  { role: "Bowler", label: "Bowlers" },
  { role: "Other", label: "Other players" },
];

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "Something went wrong. Please try again.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function App() {
  const [auction, setAuction] = useState(null);
  const [auth, setAuth] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [page, setPage] = useState("overview");
  const [viewedTeamId, setViewedTeamId] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [teamDialogOpen, setTeamDialogOpen] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState(null);
  const [teamNameDraft, setTeamNameDraft] = useState("");
  const [teamLogoDraft, setTeamLogoDraft] = useState("");
  const [teamPasswordDraft, setTeamPasswordDraft] = useState("");
  const [savingTeam, setSavingTeam] = useState(false);
  const [captainPlayerIdDraft, setCaptainPlayerIdDraft] = useState("");
  const [viceCaptainPlayerIdDraft, setViceCaptainPlayerIdDraft] = useState("");
  const [savingLeadership, setSavingLeadership] = useState(false);
  const [unsoldTeamSelections, setUnsoldTeamSelections] = useState({});
  const [assigningUnsoldPlayerId, setAssigningUnsoldPlayerId] = useState("");
  const [removingPlayerId, setRemovingPlayerId] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [playerRole, setPlayerRole] = useState("Batter");
  const [playerBidAmount, setPlayerBidAmount] = useState("");
  const [selectedPlayer, setSelectedPlayer] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("");
  const [saleAmount, setSaleAmount] = useState("");
  const [teamCount, setTeamCount] = useState(4);
  const [startingPoints, setStartingPoints] = useState(1000);
  const [savingSale, setSavingSale] = useState(false);
  const [finishingAuction, setFinishingAuction] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await request("/api/auction");
      setAuction(data);
      setTeamCount(data.teams.length || 4);
      setStartingPoints(data.startingPoints || 1000);
      setError("");
    } catch (err) {
      if (err.status === 401) {
        setAuth(null);
        setAuction(null);
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      try {
        const { user } = await request("/api/auth/me");
        if (!active) return;
        setAuth(user);
        if (user.role === "team") {
          setViewedTeamId(user.teamId);
          setPage("team-dashboard");
        }
        await refresh();
      } catch (err) {
        if (active && err.status !== 401) setLoginError(err.message);
        if (active) setLoading(false);
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    restoreSession();
    return () => { active = false; };
  }, [refresh]);

  const teams = auction?.teams || [];
  const availablePlayers = auction?.players?.filter((player) => !player.sold && !player.unsold) || [];
  const soldPlayers = auction?.players?.filter((player) => player.sold) || [];
  const unsoldPlayers = auction?.players?.filter((player) => player.unsold) || [];
  const teamRosterPlayers = auction?.players?.filter((player) => player.sold || player.assignedAfterAuction) || [];
  const totalPoints = useMemo(() => teams.reduce((sum, team) => sum + team.points, 0), [teams]);
  const activePlayer = availablePlayers.find((player) => player._id === selectedPlayer);
  const assignedTeam = teams.find((team) => team._id === selectedTeam);
  const viewedTeam = teams.find((team) => team._id === viewedTeamId);
  const viewedTeamPlayers = teamRosterPlayers.filter((player) => player.teamId === viewedTeamId);
  const activeNavItems = auth?.role === "team" ? teamNavItems : navItems;
  const breadcrumbLabel = page === "team-dashboard"
    ? viewedTeam?.name || "Team dashboard"
    : activeNavItems.find((item) => item.id === page)?.label;

  useEffect(() => {
    if (availablePlayers.length && !availablePlayers.some((player) => player._id === selectedPlayer)) {
      setSelectedPlayer(availablePlayers[0]._id);
      setSaleAmount(String(availablePlayers[0].basePrice || ""));
    }
  }, [availablePlayers, selectedPlayer]);

  useEffect(() => {
    if (teams.length && !teams.some((team) => team._id === selectedTeam)) setSelectedTeam(teams[0]._id);
  }, [teams, selectedTeam]);

  useEffect(() => {
    setCaptainPlayerIdDraft(viewedTeam?.captainPlayerId || "");
    setViceCaptainPlayerIdDraft(viewedTeam?.viceCaptainPlayerId || "");
  }, [viewedTeamId, viewedTeam?.captainPlayerId, viewedTeam?.viceCaptainPlayerId]);

  const flash = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3200);
  };

  const openTeamDialog = (team = null) => {
    setEditingTeamId(team?._id || null);
    setTeamNameDraft(team?.name || "");
    setTeamLogoDraft(team?.logoDataUrl || "");
    setTeamPasswordDraft("");
    setError("");
    setTeamDialogOpen(true);
  };

  const login = async (mode, credentials) => {
    setAuthBusy(true);
    setLoading(true);
    setLoginError("");
    try {
      const { user } = await request(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(credentials),
      });
      setAuth(user);
      setError("");
      setPage(user.role === "team" ? "team-dashboard" : "overview");
      if (user.role === "team") setViewedTeamId(user.teamId);
      await refresh();
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setAuthBusy(false);
    }
  };

  const logout = async () => {
    try {
      await request("/api/auth/logout", { method: "POST" });
    } catch (err) {
      setError(err.message);
    } finally {
      setAuth(null);
      setAuction(null);
      setPage("overview");
      setLoginError("");
    }
  };

  const chooseTeamLogo = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Choose a PNG, JPEG or WebP image.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Team logos must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setTeamLogoDraft(reader.result);
    };
    reader.onerror = () => setError("The selected logo could not be read. Please try another image.");
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const saveTeam = async (event) => {
    event.preventDefault();
    const name = teamNameDraft.trim();
    if (!name || name.length > 50) {
      setError("Enter a team name up to 50 characters long.");
      return;
    }
    if (!editingTeamId && teams.length >= 12) {
      setError("An auction can have no more than 12 teams.");
      return;
    }
    if ((!editingTeamId || teamPasswordDraft) && teamPasswordDraft.length < 8) {
      setError("Set a team password with at least 8 characters.");
      return;
    }
    setSavingTeam(true);
    try {
      const path = editingTeamId ? `/api/teams/${editingTeamId}` : "/api/teams";
      const body = { name, logoDataUrl: teamLogoDraft };
      if (teamPasswordDraft) body.password = teamPasswordDraft;
      const result = await request(path, {
        method: editingTeamId ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });
      setTeamDialogOpen(false);
      await refresh();
      flash(editingTeamId ? `${result.team.name} updated.` : `${result.team.name} added to the auction.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingTeam(false);
    }
  };

  const removeTeam = async (team) => {
    if (teams.length <= 2) {
      setError("An auction must keep at least two teams.");
      return;
    }
    const playerCount = auction.players.filter((player) => player.teamId === team._id).length;
    const playerWarning = playerCount
      ? ` This will permanently delete ${playerCount} player record${playerCount === 1 ? "" : "s"} and their sale history.`
      : "";
    if (!window.confirm(`Remove ${team.name}?${playerWarning} Its remaining points will also be removed. This cannot be undone.`)) return;

    setSavingTeam(true);
    try {
      await request(`/api/teams/${team._id}`, { method: "DELETE" });
      await refresh();
      flash(`${team.name} removed from the auction.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingTeam(false);
    }
  };

  const addPlayer = async (teamId) => {
    const amount = Number(playerBidAmount);
    const team = teams.find((item) => item._id === teamId);
    if (!playerName.trim() || playerBidAmount === "" || !Number.isSafeInteger(amount) || amount < 0 || amount > 10_000_000) {
      setError("Enter a player name and a whole-number winning bid between 0 and 10,000,000.");
      return;
    }
    if (!team) {
      setError("Choose a team to complete the sale.");
      return;
    }
    if (amount > team.points) {
      setError(`${team.name} only has ${money(team.points)} points remaining.`);
      return;
    }
    setSavingSale(true);
    try {
      const result = await request("/api/auction/sell-new", {
        method: "POST",
        body: JSON.stringify({ name: playerName, role: playerRole, amount, teamId }),
      });
      setShowAddPlayer(false);
      setPlayerName("");
      setPlayerRole("Batter");
      setPlayerBidAmount("");
      await refresh();
      flash(`${result.player.name} sold to ${result.team.name} for ${money(amount)} points.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSale(false);
    }
  };

  const markPlayerUnsold = async () => {
    if (!playerName.trim()) {
      setError("Enter the player’s name before marking them unsold.");
      return;
    }
    setSavingSale(true);
    try {
      const result = await request("/api/players/unsold", {
        method: "POST",
        body: JSON.stringify({ name: playerName, role: playerRole }),
      });
      setShowAddPlayer(false);
      setPlayerName("");
      setPlayerRole("Batter");
      setPlayerBidAmount("");
      await refresh();
      flash(`${result.player.name} added to the unsold list.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSale(false);
    }
  };

  const finishAuction = async () => {
    if (!window.confirm("Finish the auction now? Remaining unsold players will be moved to the unsold list. No more sales can be recorded, but you can still assign unsold players to teams.")) return;
    setFinishingAuction(true);
    try {
      await request("/api/auction/finish", { method: "POST" });
      await refresh();
      flash("Auction finished. You can now assign unsold players to teams.");
    } catch (err) {
      setError(err.message);
    } finally {
      setFinishingAuction(false);
    }
  };

  const assignUnsoldPlayer = async (playerId) => {
    const selectedTeamId = unsoldTeamSelections[playerId] || teams[0]?._id;
    const team = teams.find((item) => item._id === selectedTeamId);
    if (!auction?.finished) {
      setError("Finish the auction before assigning unsold players.");
      return;
    }
    if (!team) {
      setError("Choose a team for this player.");
      return;
    }

    setAssigningUnsoldPlayerId(playerId);
    try {
      const result = await request("/api/auction/assign-unsold", {
        method: "POST",
        body: JSON.stringify({ playerId, teamId: team._id }),
      });
      await refresh();
      flash(`${result.player.name} assigned to ${result.team.name} at no points cost.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setAssigningUnsoldPlayerId("");
    }
  };

  const removePlayer = async (player) => {
    const team = teams.find((item) => item._id === player.teamId);
    const refundAmount = player.sold ? Number(player.soldPrice) || 0 : 0;
    const confirmation = refundAmount > 0 && team
      ? `Remove ${player.name} from ${team.name}? This restores ${money(refundAmount)} points to the team.`
      : `Remove ${player.name} from the auction?`;
    if (!window.confirm(confirmation)) return;

    setRemovingPlayerId(player._id);
    try {
      const result = await request(`/api/players/${player._id}`, { method: "DELETE" });
      await refresh();
      flash(result.pointsRefunded > 0 && result.team
        ? `${result.player.name} removed. ${money(result.pointsRefunded)} points restored to ${result.team.name}.`
        : `${result.player.name} removed from the auction.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setRemovingPlayerId("");
    }
  };

  const sellPlayer = async (event) => {
    event.preventDefault();
    const amount = Number(saleAmount);
    if (!selectedPlayer || !selectedTeam || saleAmount === "" || !Number.isSafeInteger(amount) || amount < 0) {
      setError("Choose a player and team, and enter a whole-number sale amount of zero or more.");
      return;
    }
    if (assignedTeam && amount > assignedTeam.points) {
      setError(`${assignedTeam.name} only has ${money(assignedTeam.points)} points remaining.`);
      return;
    }
    setSavingSale(true);
    try {
      const result = await request("/api/auction/sell", {
        method: "POST",
        body: JSON.stringify({ playerId: selectedPlayer, teamId: selectedTeam, amount }),
      });
      await refresh();
      flash(`${result.player.name} sold to ${result.team.name} for ${money(amount)} points.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSale(false);
    }
  };

  const saveSetup = async (event) => {
    event.preventDefault();
    if (!window.confirm("Starting a new auction will clear the current player list and sold-player records. Continue?")) return;
    try {
      await request("/api/auction/setup", {
        method: "POST",
        body: JSON.stringify({ teamCount: Number(teamCount), startingPoints: Number(startingPoints) }),
      });
      await refresh();
      setPage("overview");
      flash("New auction setup is ready.");
    } catch (err) {
      setError(err.message);
    }
  };

  const changePage = (nextPage) => {
    if (auth?.role === "team" && !teamNavItems.some((item) => item.id === nextPage)) return;
    setPage(nextPage);
    setMobileNav(false);
  };

  const openTeamDashboard = (teamId) => {
    setViewedTeamId(auth?.role === "team" ? auth.teamId : teamId);
    setPage("team-dashboard");
    setMobileNav(false);
  };

  const saveTeamLeadership = async (event) => {
    event.preventDefault();
    if (!viewedTeam) return;
    if (viewedTeamPlayers.length && !captainPlayerIdDraft) {
      setError("Select a captain for this team’s squad.");
      return;
    }
    if (viceCaptainPlayerIdDraft && !captainPlayerIdDraft) {
      setError("Choose a captain before assigning a vice-captain.");
      return;
    }
    if (viceCaptainPlayerIdDraft === captainPlayerIdDraft && viceCaptainPlayerIdDraft) {
      setError("Captain and vice-captain must be different players.");
      return;
    }

    setSavingLeadership(true);
    try {
      await request(`/api/teams/${viewedTeam._id}/leadership`, {
        method: "PATCH",
        body: JSON.stringify({
          captainPlayerId: captainPlayerIdDraft || null,
          viceCaptainPlayerId: viceCaptainPlayerIdDraft || null,
        }),
      });
      await refresh();
      flash(`${viewedTeam.name} leadership saved.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingLeadership(false);
    }
  };

  const downloadTeamSquad = () => {
    if (!viewedTeam) return;
    const players = squadRoles.flatMap(({ role }) => viewedTeamPlayers.filter((player) => player.role === role));
    const rows = [
      ["Team", "Player", "Role", "Leadership", "Winning bid (points)"].map(csvCell).join(","),
      ...players.map((player) => {
        const leadership = player._id === viewedTeam.captainPlayerId
          ? "Captain"
          : player._id === viewedTeam.viceCaptainPlayerId
            ? "Vice-captain"
            : "";
        return [
          csvCell(viewedTeam.name),
          csvCell(player.name),
          csvCell(player.role),
          csvCell(leadership),
          csvCell(player.assignedAfterAuction ? "Assigned free" : player.soldPrice),
        ].join(",");
      }),
    ];
    const csv = new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(csv);
    const link = document.createElement("a");
    const fileName = viewedTeam.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "team";
    link.href = url;
    link.download = `${fileName}-squad.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadUnsoldPlayers = () => {
    const rows = [
      ["Player", "Role", "Team assignment", "Status"].map(csvCell).join(","),
      ...unsoldPlayers.map((player) => {
        const team = teams.find((item) => item._id === player.teamId);
        const status = player.assignedAfterAuction ? "Assigned after auction" : auction?.finished ? "Awaiting assignment" : "Unsold";
        return [
          csvCell(player.name),
          csvCell(player.role),
          csvCell(team?.name || ""),
          csvCell(status),
        ].join(",");
      }),
    ];
    const csv = new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(csv);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cspl-unsold-players.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (authChecking) {
    return <div className="auth-loading"><div className="spinner" /><span>Checking your sign-in...</span></div>;
  }
  if (!auth) {
    return <LoginScreen onLogin={login} busy={authBusy} error={loginError} />;
  }

  return (
    <div className="app-shell">
      {mobileNav && <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Activity size={21} strokeWidth={2.7} /></div>
          <span>CSPL Auction</span>
          <button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={19} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <div className="event-switcher">
          <div className="event-avatar"><Trophy size={17} /></div>
          <div className="event-copy"><strong>Auction workspace</strong><span>Team bidding</span></div>
          <ChevronDown size={16} className="muted-icon" />
        </div>
        <div className="nav-label">MENU</div>
        <nav className="main-nav" aria-label="Main navigation">
          {activeNavItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${page === id || (page === "team-dashboard" && id === "teams") ? "nav-active" : ""}`} onClick={() => changePage(id)}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {auth.role === "admin" && id === "teams" && <span className="nav-count">{teams.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {auth.role === "admin"
            ? <div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><strong>Need a hand?</strong><span>Get the auction running smoothly.</span><button onClick={() => changePage("setup")}>Auction settings <ArrowUpRight size={14} /></button></div>
            : <div className="help-card"><div className="help-icon"><ShieldCheck size={17} /></div><strong>Team view</strong><span>You can view auction data but cannot make changes.</span></div>}
          <div className="profile">
            <div className="profile-avatar">{auth.role === "admin" ? "AD" : auth.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
            <div className="profile-copy"><strong>{auth.name}</strong><span>{auth.role === "admin" ? "Administrator" : "Team account"}</span></div>
            <button className="icon-button profile-menu" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setMobileNav(true)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>Auction</span><span className="crumb-slash">/</span><strong>{breadcrumbLabel}</strong></div>
          <div className="topbar-right">
            <div className={`status-pill ${auction?.finished ? "status-finished" : ""}`}><span className="status-dot" /> {auction?.finished ? "Auction finished" : "Auction in progress"}</div>
            <div className="topbar-divider" />
            <button className="icon-button search-button" aria-label="Search"><Search size={19} /></button>
            <div className="topbar-avatar">{auth.role === "admin" ? "AD" : auth.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
          </div>
        </header>

        <div className="page-content">
          {error && <div className="alert alert-error" role="alert"><ShieldCheck size={18} /><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
          {notice && <div className="alert alert-success" role="status"><ShieldCheck size={18} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={16} /></button></div>}
          {loading ? <div className="loading-state"><div className="spinner" />Connecting to your auction...</div> : !auction ? <div className="panel empty-page"><CircleHelp size={25} /><strong>Auction data unavailable</strong><span>Check the API and MongoDB connection, then try again.</span><button className="button button-primary" onClick={refresh}>Retry connection</button></div> : (
            <>
              {page === "overview" && auth.role === "admin" && (
                <>
                  <div className="page-heading">
                    <div><div className="eyebrow"><span className="eyebrow-dot" /> LIVE AUCTION</div><h1>Auction control room</h1><p>Keep track of every team, bid and player in one place.</p></div>
                    <div className="auction-heading-actions"><button className="button button-primary" onClick={() => setShowAddPlayer(true)} disabled={auction.finished || savingSale}>{auction.finished ? "Auction finished" : <><Plus size={17} /> Add a player</>}</button>{!auction.finished && <button className="button button-secondary" onClick={finishAuction} disabled={finishingAuction || savingSale}>{finishingAuction ? "Finishing..." : <><CheckCircle2 size={16} /> Finish auction</>}</button>}</div>
                  </div>
                  <section className="stats-grid" aria-label="Auction summary">
                    <StatCard label="Registered teams" value={teams.length} icon={<Users size={19} />} tone="violet" helper="Ready to bid" />
                    <StatCard label="Players sold" value={soldPlayers.length} icon={<Trophy size={19} />} tone="orange" helper={`${availablePlayers.length} still available`} />
                    <StatCard label="Points in play" value={money(totalPoints)} icon={<Coins size={19} />} tone="green" helper="Across all teams" />
                    <StatCard label="Available players" value={availablePlayers.length} icon={<ClipboardList size={19} />} tone="blue" helper="Waiting to be listed" />
                  </section>

                  <section className="auction-grid">
                    <div className="panel sale-panel">
                      <div className="panel-heading"><div><div className="section-kicker">NEXT UP</div><h2>Complete a sale</h2></div><div className="live-tag"><span /> LIVE</div></div>
                      <p className="panel-description">Record the winning bid to deduct points and add the player to their new squad.</p>
                      {auction.finished ? (
                        <div className="empty-auction"><div className="empty-icon"><CheckCircle2 size={22} /></div><strong>Auction finished</strong><span>Unsold players can now be assigned to teams below.</span></div>
                      ) : availablePlayers.length ? (
                        <form className="sale-form" onSubmit={sellPlayer}>
                          <label className="field-label" htmlFor="player-select">Player on the block</label>
                          <div className="select-wrap"><select id="player-select" value={selectedPlayer} onChange={(event) => {
                            setSelectedPlayer(event.target.value);
                            const player = availablePlayers.find((item) => item._id === event.target.value);
                            setSaleAmount(String(player?.basePrice || ""));
                          }}>
                            {availablePlayers.map((player) => <option key={player._id} value={player._id}>{player.name} · {player.role}</option>)}
                          </select><ChevronDown size={16} /></div>
                          {activePlayer && <div className="player-strip"><div className={`player-avatar role-${activePlayer.role.toLowerCase()}`}>{activePlayer.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div><div className="player-strip-copy"><strong>{activePlayer.name}</strong><span>{activePlayer.role} <i /> Base price {money(activePlayer.basePrice)}</span></div><span className="on-block">ON BLOCK</span></div>}
                          <div className="form-row">
                            <div className="form-field"><label className="field-label" htmlFor="team-select">Winning team</label><div className="select-wrap team-select-wrap">{assignedTeam && <TeamBadge team={assignedTeam} className="team-select-logo" />}<select id="team-select" value={selectedTeam} onChange={(event) => setSelectedTeam(event.target.value)}>{teams.map((team) => <option key={team._id} value={team._id}>{team.name} · {money(team.points)} pts</option>)}</select><ChevronDown size={16} /></div></div>
                            <div className="form-field"><label className="field-label" htmlFor="sale-amount">Final bid amount</label><div className="amount-input"><span>PTS</span><input id="sale-amount" type="number" min="0" step="1" max={assignedTeam?.points} value={saleAmount} onChange={(event) => setSaleAmount(event.target.value)} placeholder="Enter amount" required /></div></div>
                          </div>
                          {assignedTeam && <div className="deduction-note"><ArrowDownRight size={15} /><span><strong>{money(assignedTeam.points)}</strong> points now</span><span className="note-arrow">→</span><span><strong>{money(Math.max(0, assignedTeam.points - Number(saleAmount || 0)))}</strong> after sale</span></div>}
                          <button className="button button-primary sale-submit" disabled={savingSale || !teams.length}>{savingSale ? "Recording sale..." : <><BadgeDollarSign size={17} /> Confirm sale & assign player</>}</button>
                        </form>
                      ) : (
                        <div className="empty-auction"><div className="empty-icon"><ClipboardList size={22} /></div><strong>No players on the block yet</strong><span>Add your first player to start recording sales.</span><button className="button button-secondary" onClick={() => setShowAddPlayer(true)}><Plus size={16} /> Add a player</button></div>
                      )}
                    </div>
                    <div className="panel teams-panel">
                      <div className="panel-heading"><div><div className="section-kicker">THE LINE-UP</div><h2>Team standings</h2></div><button className="text-button" onClick={() => changePage("teams")}>View all <ArrowUpRight size={14} /></button></div>
                      <div className="team-list">
                        {teams.slice(0, 5).map((team, index) => <TeamRow key={team._id} team={team} rank={index + 1} onClick={() => openTeamDashboard(team._id)} />)}
                        {!teams.length && <div className="empty-small">Set up teams to see the standings.</div>}
                      </div>
                      <div className="team-list-footer"><span><span className="status-dot" /> {teams.length} teams active</span><button onClick={() => changePage("setup")}>Manage teams <ArrowUpRight size={14} /></button></div>
                    </div>
                  </section>

                  <section className="panel unsold-panel">
                    <div className="panel-heading"><div><div className="section-kicker">AUCTION RESULTS</div><h2>Unsold players</h2></div><div className="unsold-panel-actions"><span className="activity-count">{unsoldPlayers.length} {unsoldPlayers.length === 1 ? "player" : "players"}</span><button className="button button-secondary" onClick={downloadUnsoldPlayers}><Download size={14} /> Download CSV</button></div></div>
                    <p className="panel-description">Players marked unsold are listed here. Once the auction is finished, assign them to a team without deducting points.</p>
                    {unsoldPlayers.length ? <div className="unsold-player-list">{unsoldPlayers.map((player) => {
                      const assignedTeam = teams.find((team) => team._id === player.teamId);
                      const chosenTeamId = teams.some((team) => team._id === unsoldTeamSelections[player._id])
                        ? unsoldTeamSelections[player._id]
                        : teams[0]?._id || "";
                      return <div className="unsold-player-row" key={player._id}><div className="mini-player-avatar">{player.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div><div className="unsold-player-copy"><strong>{player.name}</strong><span>{player.role}</span></div>{player.assignedAfterAuction && assignedTeam ? <div className="unsold-assigned-team"><TeamBadge team={assignedTeam} className="unsold-team-logo" /><span>{assignedTeam.name}</span><span className="assigned-free-badge">ASSIGNED · FREE</span></div> : !auction.finished ? <span className="unsold-waiting">AWAITING AUCTION FINISH</span> : <div className="unsold-assign-controls"><div className="select-wrap"><select aria-label={`Assign ${player.name} to a team`} value={chosenTeamId} onChange={(event) => setUnsoldTeamSelections((current) => ({ ...current, [player._id]: event.target.value }))}>{teams.map((team) => <option key={team._id} value={team._id}>{team.name}</option>)}</select><ChevronDown size={16} /></div><button className="button button-primary assign-unsold-button" onClick={() => assignUnsoldPlayer(player._id)} disabled={assigningUnsoldPlayerId === player._id}>{assigningUnsoldPlayerId === player._id ? "Assigning..." : "Assign"}</button></div>}</div>;
                    })}</div> : <div className="empty-activity">{auction.finished ? "No unsold players to assign." : "Players marked unsold will appear here. Download the CSV or finish the auction to assign them."}</div>}
                  </section>

                  <section className="panel activity-panel">
                    <div className="panel-heading"><div><div className="section-kicker">RECENT ACTIVITY</div><h2>Latest sales</h2></div><span className="activity-count">{soldPlayers.length} {soldPlayers.length === 1 ? "sale" : "sales"}</span></div>
                    {soldPlayers.length ? <div className="sales-table-wrap"><table className="sales-table"><thead><tr><th>PLAYER</th><th>TEAM</th><th>WINNING BID</th><th>STATUS</th></tr></thead><tbody>{[...soldPlayers].reverse().slice(0, 5).map((player) => {
                      const team = teams.find((item) => item._id === player.teamId);
                      return <tr key={player._id}><td><div className="table-player"><div className="mini-player-avatar">{player.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div><div><strong>{player.name}</strong><span>{player.role}</span></div></div></td><td><span className="team-name-cell">{team?.name || "Team removed"}</span></td><td><strong className="winning-bid">{money(player.soldPrice)} <small>pts</small></strong></td><td><span className="sold-badge">SOLD</span></td></tr>;
                    })}</tbody></table></div> : <div className="empty-activity"><span>No sales yet. Your completed player sales will appear here.</span></div>}
                  </section>
                </>
              )}

              {page === "teams" && auth.role === "admin" && (
                <>
                  <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> SQUAD OVERVIEW</div><h1>Teams & squads</h1><p>Check each team’s remaining points and players picked up so far.</p></div><div className="page-heading-actions"><button className="button button-primary" onClick={() => openTeamDialog()} disabled={teams.length >= 12} title={teams.length >= 12 ? "Maximum of 12 teams" : "Add a team"}><Plus size={16} /> Add team</button><button className="button button-secondary" onClick={() => changePage("setup")}><Settings size={16} /> Manage setup</button></div></div>
                  <section className="team-cards-grid">{teams.map((team, index) => <TeamCard key={team._id} team={team} index={index} players={teamRosterPlayers.filter((player) => player.teamId === team._id)} onOpen={() => openTeamDashboard(team._id)} onEdit={() => openTeamDialog(team)} onRemove={() => removeTeam(team)} disabled={savingTeam} />)}</section>
                  {!teams.length && <div className="panel empty-page"><Users size={25} /><strong>No teams configured</strong><span>Set up your auction to add teams.</span><button className="button button-primary" onClick={() => changePage("setup")}>Set up auction</button></div>}
                  <section className="panel roster-panel">
                    <div className="panel-heading"><div><div className="section-kicker">ALL PLAYERS</div><h2>Player auction list</h2></div><span className="activity-count">{auction.players.length} total</span></div>
                    <p className="panel-description">Remove a player here. Their winning bid is refunded to their team.</p>
                    <div className="roster-list">{auction.players.length ? auction.players.map((player) => {
                      const playerTeam = teams.find((team) => team._id === player.teamId);
                      return <div className="roster-row" key={player._id}>
                        <div className="mini-player-avatar">{player.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
                        <div className="roster-name"><strong>{player.name}</strong><span>{player.role}</span></div>
                        <span className="roster-base">Base {money(player.basePrice)} pts</span>
                        {player.sold ? <span className="sold-badge">{playerTeam?.name || "SOLD"}</span> : player.unsold ? <span className="unsold-badge">{player.assignedAfterAuction ? playerTeam?.name || "ASSIGNED" : "UNSOLD"}</span> : <span className="available-badge">AVAILABLE</span>}
                        <button className="roster-remove-button" type="button" onClick={() => removePlayer(player)} aria-label={`Remove ${player.name}`} title={player.sold ? `Refund ${money(player.soldPrice)} points to ${playerTeam?.name || "their team"}` : "Remove player"} disabled={removingPlayerId === player._id}><Trash2 size={14} /></button>
                      </div>;
                    }) : <div className="empty-activity">No players added yet.</div>}</div>
                  </section>
                </>
              )}

              {page === "team-auction" && auth.role === "team" && (
                <>
                  <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> AUCTION STATUS</div><h1>Auction players</h1><p>View player availability, completed sales and the unsold list.</p></div></div>
                  <section className="panel roster-panel">
                    <div className="panel-heading"><div><div className="section-kicker">PLAYER STATUS</div><h2>All auction players</h2></div><span className="activity-count">{auction.players.length} total</span></div>
                    <div className="roster-list">{auction.players.length ? auction.players.map((player) => {
                      const playerTeam = teams.find((team) => team._id === player.teamId);
                      return <div className="roster-row" key={player._id}>
                        <div className="mini-player-avatar">{player.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
                        <div className="roster-name"><strong>{player.name}</strong><span>{player.role}</span></div>
                        <span className="roster-base">{player.sold ? playerTeam ? `${money(player.soldPrice)} pts` : "Sold" : `Base ${money(player.basePrice)} pts`}</span>
                        {player.sold ? <span className="sold-badge">{playerTeam?.name || "SOLD"}</span> : player.unsold ? <span className="unsold-badge">{player.assignedAfterAuction ? playerTeam?.name || "ASSIGNED" : "UNSOLD"}</span> : <span className="available-badge">AVAILABLE</span>}
                      </div>;
                    }) : <div className="empty-activity">No players have been added to the auction yet.</div>}</div>
                  </section>
                  <section className="panel unsold-panel">
                    <div className="panel-heading"><div><div className="section-kicker">AUCTION RESULTS</div><h2>Unsold players</h2></div><span className="activity-count">{unsoldPlayers.length} {unsoldPlayers.length === 1 ? "player" : "players"}</span></div>
                    {unsoldPlayers.length
                      ? <div className="unsold-player-list">{unsoldPlayers.map((player) => {
                        const assignedTeam = teams.find((team) => team._id === player.teamId);
                        return <div className="unsold-player-row" key={player._id}>
                          <div className="mini-player-avatar">{player.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
                          <div className="unsold-player-copy"><strong>{player.name}</strong><span>{player.role}</span></div>
                          {player.assignedAfterAuction
                            ? assignedTeam
                              ? <div className="unsold-assigned-team"><TeamBadge team={assignedTeam} className="unsold-team-logo" /><span>{assignedTeam.name}</span><span className="assigned-free-badge">ASSIGNED · FREE</span></div>
                              : <span className="assigned-free-badge">ASSIGNED · FREE</span>
                            : <span className="unsold-waiting">{auction.finished ? "AWAITING ASSIGNMENT" : "UNSOLD"}</span>}
                        </div>;
                      })}</div>
                      : <div className="empty-activity">No unsold players.</div>}
                  </section>
                </>
              )}

              {page === "team-dashboard" && viewedTeam && (
                <>
                  <div className="team-dashboard-toolbar"><button className="button button-secondary" onClick={() => changePage(auth.role === "team" ? "team-auction" : "teams")}><ArrowLeft size={15} /> {auth.role === "team" ? "Auction players" : "All teams"}</button>{auth.role === "admin" && <div className="team-dashboard-actions"><button className="button button-secondary" onClick={downloadTeamSquad}><Download size={15} /> Download squad CSV</button><button className="button button-secondary" onClick={() => openTeamDialog(viewedTeam)}><Pencil size={14} /> Edit team</button></div>}</div>
                  <section className="team-dashboard-banner">
                    {viewedTeam.logoDataUrl
                      ? <img className="team-dashboard-watermark" src={viewedTeam.logoDataUrl} alt="" />
                      : <div className="team-dashboard-watermark team-dashboard-watermark-text">{viewedTeam.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>}
                    <div className="team-dashboard-banner-copy">                    <div className="team-dashboard-kicker">TEAM SQUAD · {auction.finished ? "AUCTION FINISHED" : "LIVE AUCTION"}</div><h1>{viewedTeam.name}</h1><p>Every player signed by this team, organized by playing role.</p></div>
                    <TeamBadge team={viewedTeam} className="team-dashboard-logo" />
                  </section>
                  <section className="team-dashboard-stats">
                    <div className="team-dashboard-stat"><span>POINTS REMAINING</span><strong>{money(viewedTeam.points)} <small>pts</small></strong></div>
                    <div className="team-dashboard-stat"><span>PLAYERS SIGNED</span><strong>{viewedTeamPlayers.length}</strong></div>
                    <div className="team-dashboard-stat"><span>POINTS SPENT</span><strong>{money(Math.max(0, viewedTeam.startingPoints - viewedTeam.points))} <small>pts</small></strong></div>
                  </section>
                  <section className="panel leadership-panel">
                    <div className="leadership-heading"><div><div className="section-kicker">TEAM LEADERSHIP</div><h2>Captain & vice-captain</h2></div><p>{auth.role === "admin" ? "Choose leaders from this team’s signed players." : "Leadership assignments are managed by the auction administrator."}</p></div>
                    {auth.role === "admin" && <form className="leadership-form" onSubmit={saveTeamLeadership}>
                      <div className="form-field"><label className="field-label" htmlFor="team-captain">Captain</label><div className="select-wrap"><select id="team-captain" value={captainPlayerIdDraft} onChange={(event) => { setCaptainPlayerIdDraft(event.target.value); if (!event.target.value || event.target.value === viceCaptainPlayerIdDraft) setViceCaptainPlayerIdDraft(""); }}><option value="">Select a captain</option>{viewedTeamPlayers.map((player) => <option key={player._id} value={player._id}>{player.name} · {player.role}</option>)}</select><ChevronDown size={16} /></div></div>
                      <div className="form-field"><label className="field-label" htmlFor="team-vice-captain">Vice-captain <span className="optional-label">OPTIONAL</span></label><div className="select-wrap"><select id="team-vice-captain" value={viceCaptainPlayerIdDraft} disabled={!captainPlayerIdDraft} onChange={(event) => setViceCaptainPlayerIdDraft(event.target.value)}><option value="">No vice-captain</option>{viewedTeamPlayers.filter((player) => player._id !== captainPlayerIdDraft).map((player) => <option key={player._id} value={player._id}>{player.name} · {player.role}</option>)}</select><ChevronDown size={16} /></div></div>
                      <button className="button button-primary leadership-save" type="submit" disabled={savingLeadership}>{savingLeadership ? "Saving..." : "Save leadership"}</button>
                    </form>}
                  </section>
                  <div className="squad-board-heading"><div><div className="section-kicker">THE ROSTER</div><h2>Squad by role</h2></div><span>{viewedTeamPlayers.length} {viewedTeamPlayers.length === 1 ? "player" : "players"} in squad</span></div>
                  <section className="squad-role-grid">
                    {squadRoles.map(({ role, label }) => {
                      const players = viewedTeamPlayers.filter((player) => player.role === role);
                      return <article className="squad-role-column" key={role}><div className="squad-role-heading"><h3>{label}</h3><span>{players.length}</span></div><div className="squad-role-players">{players.length ? players.map((player) => <div className="squad-role-player" key={player._id}><div className={`player-avatar role-${player.role.toLowerCase()}`}>{player.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div><div className="squad-role-player-copy"><strong>{player.name}</strong><span>{player.role}{player._id === viewedTeam.captainPlayerId && <b className="leadership-badge">CAPTAIN</b>}{player._id === viewedTeam.viceCaptainPlayerId && <b className="leadership-badge vice-badge">VICE-CAPTAIN</b>}</span></div><b>{player.assignedAfterAuction ? "Assigned free" : <>{money(player.soldPrice)} <small>pts</small></>}</b></div>) : <div className="squad-role-empty">No {label.toLowerCase()} signed yet</div>}</div></article>;
                    })}
                  </section>
                </>
              )}

              {page === "team-dashboard" && !viewedTeam && <div className="panel empty-page"><Users size={25} /><strong>Team not found</strong><span>It may have been removed from this auction.</span><button className="button button-primary" onClick={() => changePage(auth.role === "team" ? "team-auction" : "teams")}>Back to teams</button></div>}

              {page === "setup" && auth.role === "admin" && (
                <>
                  <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> ADMIN SETTINGS</div><h1>Auction setup</h1><p>Choose how many teams are taking part and set their starting points.</p></div></div>
                  <div className="setup-layout">
                    <form className="panel setup-panel" onSubmit={saveSetup}>
                      <div className="panel-heading"><div><div className="section-kicker">AUCTION CONFIGURATION</div><h2>Starting lineup</h2></div><div className="setup-icon"><Settings size={18} /></div></div>
                      <p className="panel-description">Set the starting budget and team count for a new auction. Manage names and logos from Teams & squads.</p>
                      <div className="setup-fields">
                        <div className="form-field"><label className="field-label" htmlFor="team-count">Number of teams</label><div className="number-control"><button type="button" onClick={() => setTeamCount((count) => Math.max(2, Number(count) - 1))} aria-label="Decrease team count">−</button><input id="team-count" type="number" min="2" max="12" value={teamCount} onChange={(event) => setTeamCount(event.target.value)} required /><button type="button" onClick={() => setTeamCount((count) => Math.min(12, Number(count) + 1))} aria-label="Increase team count">+</button></div><span className="field-hint">Choose between 2 and 12 teams.</span></div>
                        <div className="form-field"><label className="field-label" htmlFor="starting-points">Points per team</label><div className="amount-input setup-amount"><span>PTS</span><input id="starting-points" type="number" min="1" max="10000000" value={startingPoints} onChange={(event) => setStartingPoints(event.target.value)} required /></div><span className="field-hint">Each team starts with this auction budget.</span></div>
                      </div>
                      <div className="setup-preview"><div className="preview-icon"><Coins size={18} /></div><div><strong>{teamCount || 0} teams <span>×</span> {money(startingPoints)} points</strong><span>{money(Number(teamCount || 0) * Number(startingPoints || 0))} total points in the auction</span></div></div>
                      <div className="setup-warning"><CircleHelp size={16} /><span>Starting a new auction resets the current player list, sales and team balances.</span></div>
                      <button className="button button-primary setup-submit" type="submit"><Settings size={16} /> Save & start new auction</button>
                    </form>
                    <div className="setup-side">
                      <div className="panel setup-info"><div className="info-icon"><ShieldCheck size={19} /></div><h3>Built for a smooth auction</h3><p>When you confirm a sale, the winning team’s points are automatically deducted and the player is added to its squad.</p><div className="info-divider" /><div className="info-step"><span>01</span><div><strong>Enter player details</strong><small>Add the player’s name, role and final winning bid.</small></div></div><div className="info-step"><span>02</span><div><strong>Tap the winning team</strong><small>Choose the team logo to confirm the sale instantly.</small></div></div><div className="info-step"><span>03</span><div><strong>Squad updates automatically</strong><small>Points and team rosters update as soon as the sale is saved.</small></div></div></div>
                      <div className="setup-current"><div className="section-kicker">CURRENT SETUP</div><div className="current-setup-number">{teams.length}<span> teams</span></div><div className="current-setup-sub">{money(auction.startingPoints)} starting points each</div><div className="current-team-chips">{teams.slice(0, 4).map((team, index) => <span key={team._id} className={`team-chip chip-${index % 4}`}><TeamBadge team={team} className="team-chip-logo" />{team.name}</span>)}{teams.length > 4 && <span className="team-chip">+{teams.length - 4}</span>}</div></div>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          <footer className="page-footer"><span>CSPL Auction <i>·</i> {auth.role === "admin" ? "Admin dashboard" : "Team view · read only"}</span><span>Built for your next big game <Trophy size={13} /></span></footer>
        </div>
      </main>

      {teamDialogOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingTeam) setTeamDialogOpen(false); }}><div className="modal team-editor-modal" role="dialog" aria-modal="true" aria-labelledby="team-editor-title"><div className="modal-heading"><div><div className="section-kicker">TEAM MANAGEMENT</div><h2 id="team-editor-title">{editingTeamId ? "Edit team" : "Add a team"}</h2></div><button className="icon-button" onClick={() => setTeamDialogOpen(false)} aria-label="Close" disabled={savingTeam}><X size={20} /></button></div><p className="panel-description">{editingTeamId ? "Update the team name or logo. Leave the password blank to keep the current team login." : `The new team starts with ${money(auction.startingPoints)} points. Create its login password here.`}</p>{error && <div className="modal-error" role="alert">{error}</div>}<form onSubmit={saveTeam}><div className="form-field"><label className="field-label" htmlFor="team-name">Team name</label><input className="text-input" id="team-name" value={teamNameDraft} onChange={(event) => setTeamNameDraft(event.target.value)} placeholder="e.g. CSPL Strikers" required maxLength={50} /></div><div className="form-field"><label className="field-label" htmlFor="team-password">Team login password</label><input className="text-input" id="team-password" type="password" value={teamPasswordDraft} onChange={(event) => setTeamPasswordDraft(event.target.value)} placeholder={editingTeamId ? "Leave blank to keep current password" : "Set a password"} required={!editingTeamId} minLength={8} maxLength={128} autoComplete="new-password" /><span className="field-hint">{editingTeamId ? "Enter a new password only when resetting this team’s login." : "Use at least 8 characters. The password is stored securely as a hash."}</span></div><div className="form-field"><span className="field-label">Team logo</span><div className="logo-upload-row"><TeamBadge team={{ name: teamNameDraft || "Team", logoDataUrl: teamLogoDraft }} className="team-logo-large" /><div className="logo-upload-actions"><label className="button button-secondary upload-logo-button"><Upload size={15} />{teamLogoDraft ? "Replace logo" : "Upload logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseTeamLogo} /></label>{teamLogoDraft && <button className="text-button" type="button" onClick={() => setTeamLogoDraft("")}>Remove logo</button>}<span className="field-hint">PNG, JPEG or WebP · max 2 MB</span></div></div></div><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setTeamDialogOpen(false)} disabled={savingTeam}>Cancel</button><button type="submit" className="button button-primary" disabled={savingTeam}>{savingTeam ? "Saving..." : editingTeamId ? "Save changes" : "Add team"}</button></div></form></div></div>}

      {showAddPlayer && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingSale) setShowAddPlayer(false); }}>
        <div className="modal quick-sale-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-heading"><div><div className="section-kicker">AUCTION RESULT</div><h2 id="modal-title">Record a player</h2></div><button className="icon-button" onClick={() => setShowAddPlayer(false)} aria-label="Close" disabled={savingSale}><X size={20} /></button></div>
          <p className="panel-description">Enter the player’s name and role. Tap a team to record a sale, or mark the player unsold if there were no bids.</p>
          <form onSubmit={(event) => event.preventDefault()}>
            <div className="form-field"><label className="field-label" htmlFor="new-player-name">Player name</label><input className="text-input" id="new-player-name" value={playerName} onChange={(event) => setPlayerName(event.target.value)} placeholder="e.g. Alex Morgan" autoFocus required maxLength={70} /></div>
            <div className="form-row modal-row">
              <div className="form-field"><label className="field-label" htmlFor="player-role">Playing role</label><div className="select-wrap"><select id="player-role" value={playerRole} onChange={(event) => setPlayerRole(event.target.value)}><option>Batter</option><option>Bowler</option><option>All-rounder</option><option>Wicketkeeper</option><option>Other</option></select><ChevronDown size={16} /></div></div>
              <div className="form-field"><label className="field-label" htmlFor="player-bid">Winning bid <span className="optional-label">FOR SOLD PLAYERS</span></label><div className="amount-input"><span>PTS</span><input id="player-bid" type="number" min="0" max="10000000" step="1" value={playerBidAmount} onChange={(event) => setPlayerBidAmount(event.target.value)} placeholder="Enter amount" /></div></div>
            </div>
            <div className="quick-team-heading"><label className="field-label">Tap the winning team</label><span>Points remaining</span></div>
            <div className="quick-team-grid">{teams.map((team, index) => { const colors = ["team-violet", "team-orange", "team-green", "team-blue", "team-pink"]; const bid = Number(playerBidAmount); const validBid = playerBidAmount !== "" && Number.isSafeInteger(bid) && bid >= 0 && bid <= 10_000_000; const canAfford = validBid && bid <= team.points; return <button type="button" className="quick-team-button" key={team._id} onClick={() => addPlayer(team._id)} disabled={savingSale || !canAfford} title={canAfford ? `Sell to ${team.name} for ${money(playerBidAmount)} points` : playerBidAmount === "" ? "Enter a winning bid first" : `${team.name} does not have enough points`}><TeamBadge team={team} className={colors[index % colors.length]} /><span className="quick-team-name">{team.name}</span><strong>{money(team.points)} <small>pts</small></strong></button>; })}{!teams.length && <span className="quick-team-empty">Set up teams before recording player sales.</span>}</div>
            <div className="quick-sale-hint"><ShieldCheck size={15} /><span>Choosing a team immediately deducts the bid and adds the player to its squad.</span></div>
            <button type="button" className="button button-secondary mark-unsold-button" onClick={markPlayerUnsold} disabled={savingSale}>{savingSale ? "Saving..." : "Mark player unsold"}</button>
          </form>
        </div>
      </div>}
    </div>
  );
}

function LoginScreen({ onLogin, busy, error }) {
  const [mode, setMode] = useState("team");
  const [teamName, setTeamName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const submit = (event) => {
    event.preventDefault();
    onLogin(mode, mode === "team" ? { teamName, password } : { username, password });
  };

  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand">
          <div className="brand-mark"><Activity size={21} strokeWidth={2.7} /></div>
          <span>CSPL Auction</span>
        </div>
        <div className="login-intro">
          <div className="eyebrow"><span className="eyebrow-dot" /> CRICKET AUCTION</div>
          <h1 id="login-title">Welcome back</h1>
          <p>Sign in to follow your team or manage the auction.</p>
        </div>
        <div className="login-tabs" role="tablist" aria-label="Choose account type">
          <button type="button" role="tab" aria-selected={mode === "team"} className={mode === "team" ? "login-tab login-tab-active" : "login-tab"} onClick={() => setMode("team")}>Team login</button>
          <button type="button" role="tab" aria-selected={mode === "admin"} className={mode === "admin" ? "login-tab login-tab-active" : "login-tab"} onClick={() => setMode("admin")}>Admin login</button>
        </div>
        {error && <div className="login-error" role="alert"><ShieldCheck size={16} /><span>{error}</span></div>}
        <form className="login-form" onSubmit={submit}>
          {mode === "team"
            ? <div className="form-field"><label className="field-label" htmlFor="login-team-name">Team name</label><input className="text-input" id="login-team-name" value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Enter your team name" autoComplete="username" required /></div>
            : <div className="form-field"><label className="field-label" htmlFor="login-admin-name">Admin username</label><input className="text-input" id="login-admin-name" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter admin username" autoComplete="username" required /></div>}
          <div className="form-field"><label className="field-label" htmlFor="login-password">Password</label><input className="text-input" id="login-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter password" autoComplete="current-password" required /></div>
          <button className="button button-primary login-submit" type="submit" disabled={busy}>{busy ? "Signing in..." : `Sign in as ${mode === "admin" ? "admin" : "team"}`}</button>
        </form>
        <p className="login-note">{mode === "team" ? "Team accounts can view their squad and auction status." : "Admin credentials are configured in server/.env."}</p>
      </section>
      <span className="login-footer">CSPL AUCTION · BUILT FOR THE BIG GAME</span>
    </main>
  );
}

function StatCard({ label, value, icon, tone, helper }) {
  return <div className="stat-card"><div className={`stat-icon stat-${tone}`}>{icon}</div><span className="stat-label">{label}</span><div className="stat-value">{value}</div><span className="stat-helper">{helper}</span><div className={`stat-trend trend-${tone}`}><ArrowUpRight size={14} /></div></div>;
}

function TeamRow({ team, rank, onClick }) {
  const colors = ["team-violet", "team-orange", "team-green", "team-blue", "team-pink"];
  return <button type="button" className="team-row team-row-button" onClick={onClick} aria-label={`Open ${team.name} dashboard`}><span className="team-rank">{String(rank).padStart(2, "0")}</span><TeamBadge team={team} className={colors[(rank - 1) % colors.length]} /><span className="team-row-copy"><strong>{team.name}</strong><span>{team.playersBought} {team.playersBought === 1 ? "player" : "players"} picked</span></span><span className="team-points"><strong>{money(team.points)}</strong><span>pts left</span></span></button>;
}

function TeamBadge({ team, className = "" }) {
  const initials = team.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "T";
  return <span className={`team-logo ${className} ${team.logoDataUrl ? "team-logo-image" : ""}`}>{team.logoDataUrl ? <img src={team.logoDataUrl} alt="" /> : initials}</span>;
}

function TeamCard({ team, index, players, onOpen, onEdit, onRemove, disabled }) {
  const colors = ["team-violet", "team-orange", "team-green", "team-blue", "team-pink"];
  const spent = Math.max(0, team.startingPoints - team.points);
  const percentage = team.startingPoints ? Math.min(100, (spent / team.startingPoints) * 100) : 0;
  return <article className="panel team-card"><button type="button" className="team-card-open" onClick={onOpen} aria-label={`Open ${team.name} team dashboard`}><div className="team-card-heading"><TeamBadge team={team} className={`team-logo-large ${colors[index % colors.length]}`} /><div className="team-card-title"><div className="team-rank-label">TEAM {String(index + 1).padStart(2, "0")}</div><h2>{team.name}</h2><span className="team-login-status">{team.hasPassword ? "LOGIN READY" : "TEAM LOGIN NOT SET"}</span></div></div><div className="team-budget"><span>POINTS REMAINING</span><strong>{money(team.points)} <small>pts</small></strong></div><div className="budget-track"><span style={{ width: `${percentage}%` }} /></div><div className="budget-caption"><span>{money(spent)} spent</span><span>{money(team.startingPoints)} budget</span></div><div className="team-card-roster"><div className="roster-title">SQUAD <span>{players.length}</span></div>{players.length ? players.slice(0, 3).map((player) => <div className="squad-player" key={player._id}><span className="squad-player-dot" /><span>{player.name}</span><strong>{player.assignedAfterAuction ? "Assigned free" : `${money(player.soldPrice)} pts`}</strong></div>) : <div className="empty-squad">No players signed yet</div>}{players.length > 3 && <div className="team-card-more">+{players.length - 3} more · Open squad</div>}</div></button><div className="team-card-actions"><button className="icon-button" onClick={onEdit} aria-label={`Edit ${team.name}`} disabled={disabled}><Pencil size={15} /></button><button className="icon-button team-delete-button" onClick={onRemove} aria-label={`Remove ${team.name}`} disabled={disabled}><Trash2 size={15} /></button></div></article>;
}

export default App;
