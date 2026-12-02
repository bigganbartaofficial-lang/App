import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Flame,
  MessageSquare,
  Search,
  Send,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  AccountType,
  COMPETITIVE_LEVELS,
  DEFAULT_GAMES,
  ESPORTS_REGIONS,
  PLAYER_AVAILABILITIES,
  PLAYER_ROLES,
  PlayerProfile,
  TeamProfile,
} from '../types/esports';
import {
  createRecruitmentItem,
  toggleFollow,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';

interface DiscoverViewProps {
  currentUid: string;
  accountType: AccountType;
  actorName: string;
  actorAvatar?: string;
  myPlayerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  players: PlayerProfile[];
  teams: TeamProfile[];
  gameOptions: string[];
  followingKeys: Set<string>;
  onSelectPlayer: (p: PlayerProfile) => void;
  onSelectTeam: (t: TeamProfile) => void;
  onMessageUser: (uid: string, name: string, avatar?: string, role?: string) => void;
  onHypeCall: (target: {
    targetType: 'player' | 'team';
    targetId: string;
    targetOwnerUid: string;
    targetName: string;
  }) => void;
}

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  currentUid,
  accountType,
  actorName,
  actorAvatar,
  myPlayerProfile,
  myTeam,
  players,
  teams,
  gameOptions,
  followingKeys,
  onSelectPlayer,
  onSelectTeam,
  onMessageUser,
  onHypeCall,
}) => {
  const games = gameOptions.length > 0 ? gameOptions : DEFAULT_GAMES;
  const [section, setSection] = useState<'players' | 'teams'>(
    accountType === 'manager' ? 'players' : 'teams'
  );
  const [showFilters, setShowFilters] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Player filters
  const [playerQuery, setPlayerQuery] = useState('');
  const [pGame, setPGame] = useState('All');
  const [pRole, setPRole] = useState('All');
  const [pRegion, setPRegion] = useState('All');
  const [pLevel, setPLevel] = useState('All');
  const [pAvail, setPAvail] = useState('All');
  const [pExp, setPExp] = useState('');
  const [pTeamType, setPTeamType] = useState('');
  const [pSort, setPSort] = useState<'hype' | 'followers' | 'views'>('hype');

  // Team filters
  const [teamQuery, setTeamQuery] = useState('');
  const [tGame, setTGame] = useState('All');
  const [tRegion, setTRegion] = useState('All');
  const [tLevel, setTLevel] = useState('All');
  const [tRecruiting, setTRecruiting] = useState<'all' | 'recruiting'>('all');
  const [tRole, setTRole] = useState('All');
  const [tSort, setTSort] = useState<'hype' | 'followers'>('hype');

  const filteredPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    return players
      .filter((p) => {
        if (q && !`${p.ign} ${p.displayName} ${p.username} ${p.bio || ''}`.toLowerCase().includes(q)) return false;
        if (pGame !== 'All' && p.primaryGame !== pGame && !(p.games || []).includes(pGame)) return false;
        if (pRole !== 'All' && p.preferredRole !== pRole) return false;
        if (pRegion !== 'All' && p.region !== pRegion) return false;
        if (pLevel !== 'All' && p.competitiveLevel !== pLevel) return false;
        if (pAvail !== 'All' && p.availability !== pAvail) return false;
        if (pExp.trim() && !(p.experienceYears || '').toLowerCase().includes(pExp.trim().toLowerCase())) return false;
        if (pTeamType.trim() && !(p.preferredTeamType || '').toLowerCase().includes(pTeamType.trim().toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => {
        if (pSort === 'followers') return b.followersCount - a.followersCount;
        if (pSort === 'views') return b.profileViews - a.profileViews;
        return b.hypeScore - a.hypeScore;
      });
  }, [players, playerQuery, pGame, pRole, pRegion, pLevel, pAvail, pExp, pTeamType, pSort]);

  const filteredTeams = useMemo(() => {
    const q = teamQuery.trim().toLowerCase();
    return teams
      .filter((t) => {
        if (q && !`${t.teamName} ${t.orgName} ${t.teamUsername} ${t.description || ''}`.toLowerCase().includes(q)) return false;
        if (tGame !== 'All' && t.gameCategory !== tGame) return false;
        if (tRegion !== 'All' && t.region !== tRegion) return false;
        if (tLevel !== 'All' && t.competitiveLevel !== tLevel) return false;
        if (tRecruiting === 'recruiting' && !t.isRecruiting) return false;
        if (tRole !== 'All' && !(t.requiredRoles || []).includes(tRole)) return false;
        return true;
      })
      .sort((a, b) => {
        if (tSort === 'followers') return b.followersCount - a.followersCount;
        return b.hypeScore - a.hypeScore;
      });
  }, [teams, teamQuery, tGame, tRegion, tLevel, tRecruiting, tRole, tSort]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleApplyToTeam = async (team: TeamProfile) => {
    if (!myPlayerProfile) {
      showToast('Complete your Player profile to apply to teams.');
      return;
    }
    await createRecruitmentItem({
      kind: 'application',
      team,
      player: myPlayerProfile,
      role: myPlayerProfile.preferredRole,
      message: `Applying for ${myPlayerProfile.preferredRole} (${myPlayerProfile.competitiveLevel})`,
      actorUid: currentUid,
    });
    showToast(`Application sent to ${team.teamName}!`);
  };

  const handleInvitePlayer = async (player: PlayerProfile) => {
    if (!myTeam) {
      showToast('Create your Team profile first to send roster invitations.');
      return;
    }
    await createRecruitmentItem({
      kind: 'invitation',
      team: myTeam,
      player,
      role: player.preferredRole,
      message: `Invited by ${myTeam.teamName} for ${myTeam.gameCategory} tryouts.`,
      actorUid: currentUid,
    });
    showToast(`Invitation sent to ${player.ign}!`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#111625] border border-white/10 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSection('players')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors ${
              section === 'players' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Find Players ({filteredPlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('teams')}
            className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors ${
              section === 'teams' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Find Teams ({filteredTeams.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#111625] border border-white/10 text-xs font-medium text-slate-300 hover:text-white flex items-center justify-center gap-2"
        >
          <SlidersHorizontal className="w-4 h-4 text-violet-400" />
          {showFilters ? 'Hide Filters' : 'Show Filters'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs font-medium text-emerald-300">
          {feedback}
        </div>
      )}

      {section === 'players' ? (
        <>
          {showFilters && (
            <div className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={playerQuery}
                  onChange={(e) => setPlayerQuery(e.target.value)}
                  placeholder="Search by IGN, player name, or @username..."
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <select
                  value={pGame}
                  onChange={(e) => setPGame(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Games</option>
                  {games.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <select
                  value={pRole}
                  onChange={(e) => setPRole(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Roles</option>
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <select
                  value={pRegion}
                  onChange={(e) => setPRegion(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Regions</option>
                  {ESPORTS_REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <select
                  value={pLevel}
                  onChange={(e) => setPLevel(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Tiers</option>
                  {COMPETITIVE_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <select
                  value={pAvail}
                  onChange={(e) => setPAvail(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">Any Availability</option>
                  {PLAYER_AVAILABILITIES.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
                <input
                  value={pExp}
                  onChange={(e) => setPExp(e.target.value)}
                  placeholder="Experience (e.g. 3 Years)"
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white placeholder-slate-500"
                />
                <input
                  value={pTeamType}
                  onChange={(e) => setPTeamType(e.target.value)}
                  placeholder="Preferred Team Type"
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white placeholder-slate-500"
                />
                <select
                  value={pSort}
                  onChange={(e) => setPSort(e.target.value as 'hype' | 'followers' | 'views')}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="hype">Sort: Hype Score</option>
                  <option value="followers">Sort: Followers</option>
                  <option value="views">Sort: Profile Views</option>
                </select>
              </div>
            </div>
          )}

          {filteredPlayers.length === 0 ? (
            <div className="rounded-2xl bg-[#111625] border border-white/10 p-8 text-center">
              <p className="font-display text-base font-semibold text-white">No players match your filters</p>
              <p className="text-xs text-slate-400 mt-1">Try broadening your game, region, or availability filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPlayers.map((player) => {
                const isSelf = player.uid === currentUid;
                const isFollowing = followingKeys.has(`player_${player.uid}`);
                return (
                  <div
                    key={player.uid}
                    className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer(player)}
                          className="flex items-center gap-3 text-left min-w-0"
                        >
                          <MediaAvatar src={player.avatarUrl} alt={player.ign} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-base font-bold text-white truncate hover:text-violet-300">
                                {player.ign}
                              </span>
                              {player.isVerified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                            </div>
                            <p className="text-xs text-slate-400 truncate">
                              {player.displayName} · @{player.username}
                            </p>
                          </div>
                        </button>
                        <span className="text-xs font-semibold text-violet-400 whitespace-nowrap shrink-0">
                          {player.competitiveLevel}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300">
                        {player.primaryGame} · {player.preferredRole} · {player.region} · {player.availability}
                      </p>

                      {player.achievements && player.achievements.length > 0 && (
                        <p className="text-xs text-amber-300/90 truncate">
                          Top Achievement: {player.achievements[0]}
                        </p>
                      )}

                      <div className="flex items-center gap-4 text-xs text-slate-400 font-mono tabular-nums pt-1">
                        <span>{player.followersCount} Followers</span>
                        <span>{player.hypeScore} Hype</span>
                        <span>{player.experienceYears || '1+ Yr'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => onSelectPlayer(player)}
                        className="min-h-[38px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-white"
                      >
                        Profile
                      </button>

                      {!isSelf && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              toggleFollow({
                                followerUid: currentUid,
                                followerName: actorName,
                                followerAvatar: actorAvatar,
                                targetType: 'player',
                                targetId: player.uid,
                                targetOwnerUid: player.uid,
                                currentlyFollowing: isFollowing,
                              })
                            }
                            className={`min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 ${
                              isFollowing
                                ? 'bg-white/10 text-slate-200'
                                : 'bg-violet-600 hover:bg-violet-500 text-white'
                            }`}
                          >
                            {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                            {isFollowing ? 'Following' : 'Follow'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onMessageUser(player.uid, player.ign, player.avatarUrl, player.preferredRole)
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                            Message
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onHypeCall({
                                targetType: 'player',
                                targetId: player.uid,
                                targetOwnerUid: player.uid,
                                targetName: player.ign,
                              })
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center gap-1"
                          >
                            <Flame className="w-3.5 h-3.5" /> Hype
                          </button>

                          {myTeam && (
                            <button
                              type="button"
                              onClick={() => handleInvitePlayer(player)}
                              className="min-h-[38px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1"
                            >
                              <Send className="w-3.5 h-3.5" /> Invite
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {showFilters && (
            <div className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={teamQuery}
                  onChange={(e) => setTeamQuery(e.target.value)}
                  placeholder="Search by team name, organization, or @handle..."
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <select
                  value={tGame}
                  onChange={(e) => setTGame(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Games</option>
                  {games.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <select
                  value={tRegion}
                  onChange={(e) => setTRegion(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Regions</option>
                  {ESPORTS_REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <select
                  value={tRecruiting}
                  onChange={(e) => setTRecruiting(e.target.value as 'all' | 'recruiting')}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="recruiting">Recruiting Now</option>
                </select>
                <select
                  value={tRole}
                  onChange={(e) => setTRole(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">Any Needed Role</option>
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <select
                  value={tLevel}
                  onChange={(e) => setTLevel(e.target.value)}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="All">All Tiers</option>
                  {COMPETITIVE_LEVELS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <select
                  value={tSort}
                  onChange={(e) => setTSort(e.target.value as 'hype' | 'followers')}
                  className="min-h-[40px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-xs text-white"
                >
                  <option value="hype">Sort: Hype Score</option>
                  <option value="followers">Sort: Followers</option>
                </select>
              </div>
            </div>
          )}

          {filteredTeams.length === 0 ? (
            <div className="rounded-2xl bg-[#111625] border border-white/10 p-8 text-center">
              <p className="font-display text-base font-semibold text-white">No teams match your filters</p>
              <p className="text-xs text-slate-400 mt-1">Adjust game, region, or recruitment status filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTeams.map((team) => {
                const isOwnTeam = team.managerUid === currentUid;
                const isFollowing = followingKeys.has(`team_${team.teamId}`);
                return (
                  <div
                    key={team.teamId}
                    className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectTeam(team)}
                          className="flex items-center gap-3 text-left min-w-0"
                        >
                          <MediaAvatar src={team.logoUrl} alt={team.teamName} size="md" variant="team" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-base font-bold text-white truncate hover:text-sky-300">
                                {team.teamName}
                              </span>
                              {team.isVerified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                            </div>
                            <p className="text-xs text-slate-400 truncate">
                              {team.orgName} · @{team.teamUsername}
                            </p>
                          </div>
                        </button>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                            team.isRecruiting ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        >
                          {team.isRecruiting ? 'Recruiting' : 'Roster Full'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300">
                        {team.gameCategory} · {team.region} · {team.competitiveLevel}
                        {team.requiredRoles && team.requiredRoles.length > 0
                          ? ` · Seeking: ${team.requiredRoles.join(', ')}`
                          : ''}
                      </p>

                      {team.achievements && team.achievements.length > 0 && (
                        <p className="text-xs text-amber-300/90 truncate">
                          Achievement: {team.achievements[0]}
                        </p>
                      )}

                      <div className="flex items-center gap-4 text-xs text-slate-400 font-mono tabular-nums pt-1">
                        <span>{team.followersCount} Followers</span>
                        <span>{team.hypeScore} Hype</span>
                        <span>Est. {team.establishedDate || '2026'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => onSelectTeam(team)}
                        className="min-h-[38px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-white"
                      >
                        Team Roster
                      </button>

                      {!isOwnTeam && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              toggleFollow({
                                followerUid: currentUid,
                                followerName: actorName,
                                followerAvatar: actorAvatar,
                                targetType: 'team',
                                targetId: team.teamId,
                                targetOwnerUid: team.managerUid,
                                currentlyFollowing: isFollowing,
                              })
                            }
                            className={`min-h-[38px] px-3 rounded-xl text-xs font-medium ${
                              isFollowing
                                ? 'bg-white/10 text-slate-200'
                                : 'bg-sky-600 hover:bg-sky-500 text-white'
                            }`}
                          >
                            {isFollowing ? 'Following' : 'Follow'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onMessageUser(team.managerUid, team.managerName, team.logoUrl, 'Team Manager')
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                            Manager
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onHypeCall({
                                targetType: 'team',
                                targetId: team.teamId,
                                targetOwnerUid: team.managerUid,
                                targetName: team.teamName,
                              })
                            }
                            className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 flex items-center gap-1"
                          >
                            <Flame className="w-3.5 h-3.5" /> Hype
                          </button>

                          {team.isRecruiting && myPlayerProfile && (
                            <button
                              type="button"
                              onClick={() => handleApplyToTeam(team)}
                              className="min-h-[38px] px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
                            >
                              Apply Now
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
