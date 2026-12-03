import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Check,
  Database,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  GameCategory,
  PlayerProfile,
  Post,
  ReportItem,
  TeamProfile,
} from '../types/esports';
import {
  adminDeleteGameCategory,
  adminRemovePost,
  adminResolveReport,
  adminSeedProEcosystem,
  adminToggleSuspend,
  adminToggleVerify,
  adminUpsertGameCategory,
  subscribeGameCategories,
  subscribePlayerProfiles,
  subscribePosts,
  subscribeReports,
  subscribeTeamProfiles,
} from '../lib/esportsService';

interface AdminDashboardProps {
  adminUid: string;
  onBack?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ adminUid, onBack }) => {
  const [tab, setTab] = useState<'overview' | 'players' | 'teams' | 'reports' | 'games'>('overview');
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [teams, setTeams] = useState<TeamProfile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [games, setGames] = useState<GameCategory[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add Game Form
  const [gName, setGName] = useState('');
  const [gCode, setGCode] = useState('');
  const [gGenre, setGGenre] = useState('Tactical FPS');

  useEffect(() => {
    const u1 = subscribePlayerProfiles(setPlayers, true);
    const u2 = subscribeTeamProfiles(setTeams, true);
    const u3 = subscribePosts(setPosts, true);
    const u4 = subscribeReports(setReports);
    const u5 = subscribeGameCategories(setGames, true);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3200);
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await adminSeedProEcosystem(adminUid);
      flash('Populated verified pro players, teams, rosters, game categories, and feed highlights.');
    } finally {
      setSeeding(false);
    }
  };

  const handleAddGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim() || !gCode.trim()) return;
    await adminUpsertGameCategory({
      name: gName,
      shortCode: gCode,
      genre: gGenre,
      active: true,
    });
    setGName('');
    setGCode('');
    flash(`Added game category ${gName}.`);
  };

  const openReports = reports.filter((r) => r.status === 'open');

  return (
    <div className="space-y-5">
      <div className="rounded-2xl glass-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="glass-control min-h-[42px] px-3 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-violet-300" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}
          <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-violet-400" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-white">Platform Administration</h2>
            <p className="text-xs text-slate-400">Account verification, moderation, game categories, and activity telemetry</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSeed}
          disabled={seeding}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-2 shrink-0"
        >
          <Database className="w-4 h-4" />
          {seeding ? 'Populating...' : 'Seed Pro Esports Ecosystem'}
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'overview', label: 'Activity Overview' },
            { id: 'players', label: `Players (${players.length})` },
            { id: 'teams', label: `Teams (${teams.length})` },
            { id: 'reports', label: `Reports (${openReports.length} open)` },
            { id: 'games', label: `Games (${games.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap ${
              tab === t.id
                ? 'bg-violet-600 text-white shadow-[0_6px_18px_-6px_rgba(124,58,237,0.65)]'
                : 'glass-control text-slate-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl glass-panel p-4">
              <p className="text-xs text-slate-400">Registered Players</p>
              <p className="font-mono text-2xl font-bold text-white mt-1 tabular-nums">{players.length}</p>
            </div>
            <div className="rounded-2xl glass-panel p-4">
              <p className="text-xs text-slate-400">Active Teams</p>
              <p className="font-mono text-2xl font-bold text-sky-400 mt-1 tabular-nums">{teams.length}</p>
            </div>
            <div className="rounded-2xl glass-panel p-4">
              <p className="text-xs text-slate-400">Published Posts & Reels</p>
              <p className="font-mono text-2xl font-bold text-violet-400 mt-1 tabular-nums">{posts.length}</p>
            </div>
            <div className="rounded-2xl glass-panel p-4">
              <p className="text-xs text-slate-400">Open Moderation Flags</p>
              <p className="font-mono text-2xl font-bold text-rose-400 mt-1 tabular-nums">{openReports.length}</p>
            </div>
          </div>

          <div className="rounded-2xl glass-panel p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">Recent Feed Content Moderation</h3>
            <div className="divide-y divide-white/[0.06]">
              {posts.slice(0, 8).map((p) => (
                <div key={p.postId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {p.authorName} · {p.title || p.content.slice(0, 60)}
                    </p>
                    <p className="text-xs text-slate-400">
                      {p.game} · {p.postKind} · {p.isRemoved ? 'Removed' : 'Visible'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => adminRemovePost(p.postId, !p.isRemoved)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold shrink-0 ${
                      p.isRemoved
                        ? 'bg-emerald-600/20 text-emerald-300'
                        : 'bg-rose-600/20 text-rose-300'
                    }`}
                  >
                    {p.isRemoved ? 'Restore' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'players' && (
        <div className="rounded-2xl glass-panel divide-y divide-white/[0.06]">
          {players.map((p) => (
            <div key={p.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-bold text-white">{p.ign}</span>
                  {p.isVerified && <BadgeCheck className="w-4 h-4 text-sky-400" />}
                </div>
                <p className="text-xs text-slate-400">
                  {p.displayName} · @{p.username} · {p.primaryGame} · {p.isSuspended ? 'SUSPENDED' : 'Active'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adminToggleVerify('playerProfiles', p.uid, !p.isVerified)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                    p.isVerified
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {p.isVerified ? 'Verified' : 'Verify'}
                </button>
                <button
                  type="button"
                  onClick={() => adminToggleSuspend('playerProfiles', p.uid, !p.isSuspended)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                    p.isSuspended
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  {p.isSuspended ? 'Unsuspend' : 'Suspend'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'teams' && (
        <div className="rounded-2xl glass-panel divide-y divide-white/[0.06]">
          {teams.map((t) => (
            <div key={t.teamId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-bold text-white">{t.teamName}</span>
                  {t.isVerified && <BadgeCheck className="w-4 h-4 text-sky-400" />}
                </div>
                <p className="text-xs text-slate-400">
                  {t.orgName} · Manager: {t.managerName} · {t.gameCategory} · {t.isSuspended ? 'SUSPENDED' : 'Active'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adminToggleVerify('teamProfiles', t.teamId, !t.isVerified)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                    t.isVerified
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : 'bg-white/5 text-slate-300 border border-white/10'
                  }`}
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {t.isVerified ? 'Verified Org' : 'Verify Org'}
                </button>
                <button
                  type="button"
                  onClick={() => adminToggleSuspend('teamProfiles', t.teamId, !t.isSuspended)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                    t.isSuspended
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  {t.isSuspended ? 'Unsuspend' : 'Suspend'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'reports' && (
        <div className="rounded-2xl glass-panel divide-y divide-white/[0.06]">
          {reports.length === 0 ? (
            <p className="p-6 text-sm text-slate-400 text-center">No reports filed yet.</p>
          ) : (
            reports.map((r) => (
              <div key={r.reportId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {r.targetType.toUpperCase()} ({r.targetId}) — {r.reason}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Status: {r.status} · Reporter: {r.reporterUid}
                  </p>
                </div>
                {r.status === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    {r.targetType === 'post' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminRemovePost(r.targetId, true);
                          await adminResolveReport(r.reportId, adminUid, 'resolved');
                        }}
                        className="min-h-[36px] px-3 rounded-xl bg-rose-600 text-xs font-semibold text-white"
                      >
                        Remove Post & Resolve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => adminResolveReport(r.reportId, adminUid, 'resolved')}
                      className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-xs font-semibold text-white flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => adminResolveReport(r.reportId, adminUid, 'dismissed')}
                      className="min-h-[36px] px-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-300"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'games' && (
        <div className="space-y-4">
          <form onSubmit={handleAddGame} className="rounded-2xl glass-panel p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder="Game Title (e.g. Valorant)"
              className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
            />
            <input
              required
              value={gCode}
              onChange={(e) => setGCode(e.target.value)}
              placeholder="Short Code (VAL)"
              className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm font-mono text-white"
            />
            <input
              value={gGenre}
              onChange={(e) => setGGenre(e.target.value)}
              placeholder="Genre"
              className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
            />
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Game
            </button>
          </form>

          <div className="rounded-2xl glass-panel divide-y divide-white/[0.06]">
            {games.map((g) => (
              <div key={g.gameId} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {g.name} <span className="font-mono text-xs text-slate-400">({g.shortCode})</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {g.genre} · {g.active ? 'Active' : 'Disabled'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      adminUpsertGameCategory({
                        gameId: g.gameId,
                        name: g.name,
                        shortCode: g.shortCode,
                        genre: g.genre,
                        active: !g.active,
                      })
                    }
                    className="min-h-[36px] px-3 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200"
                  >
                    {g.active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => adminDeleteGameCategory(g.gameId)}
                    aria-label="Delete game category"
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
