import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  Crosshair,
  MapPin,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Friendship, PlayerProfile, TeamProfile } from '../types/esports';
import {
  cancelOrUnfriend,
  getFriendshipId,
  respondToFriendRequest,
  sendFriendRequest,
  toggleFollow,
  updateProfileLocation,
} from '../lib/esportsService';
import {
  detectBrowserLocation,
  getNearbySuggestions,
  inferRegionFromCountry,
  NearbyCandidate,
} from '../lib/nearby';
import { MediaAvatar } from './MediaAvatar';

interface NearbySuggestionsProps {
  currentUid: string;
  actorName: string;
  actorAvatar?: string;
  myPlayerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  players: PlayerProfile[];
  teams: TeamProfile[];
  friendships: Friendship[];
  followingKeys: Set<string>;
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onSeeAllNearby?: () => void;
}

export const NearbySuggestions: React.FC<NearbySuggestionsProps> = ({
  currentUid,
  actorName,
  actorAvatar,
  myPlayerProfile,
  myTeam,
  players,
  teams,
  friendships,
  followingKeys,
  onOpenAuthor,
  onSeeAllNearby,
}) => {
  const storageKey = `strikr_dismissed_nearby_${currentUid}`;
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        return new Set(parsed);
      }
    } catch {
      // ignore storage errors
    }
    return new Set();
  });

  const currentCity = myPlayerProfile?.city || myTeam?.city || '';
  const currentCountry = myPlayerProfile?.country || myTeam?.country || 'Bangladesh';

  const [editingArea, setEditingArea] = useState(false);
  const [areaInput, setAreaInput] = useState(currentCity);
  const [countryInput, setCountryInput] = useState(currentCountry);
  const [detecting, setDetecting] = useState(false);
  const [savingArea, setSavingArea] = useState(false);
  const [areaMsg, setAreaMsg] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  useEffect(() => {
    setAreaInput(currentCity);
    setCountryInput(currentCountry);
  }, [currentCity, currentCountry]);

  const showActionToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast(null), 2600);
  };

  const friendshipMap = useMemo(() => {
    const map: Record<string, Friendship> = {};
    friendships.forEach((f) => {
      map[f.friendshipId] = f;
    });
    return map;
  }, [friendships]);

  const suggestions = useMemo(
    () =>
      getNearbySuggestions({
        currentUid,
        myPlayerProfile,
        myTeam,
        players,
        teams,
        friendships,
        dismissedKeys,
        limitCount: 15,
      }),
    [currentUid, myPlayerProfile, myTeam, players, teams, friendships, dismissedKeys]
  );

  const handleDismiss = (key: string) => {
    setDismissedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(next).slice(-80)));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleDetectArea = async () => {
    setDetecting(true);
    setAreaMsg(null);
    try {
      const loc = await detectBrowserLocation();
      setAreaInput(loc.city);
      setCountryInput(loc.country);
      setAreaMsg(`Detected: ${loc.city}, ${loc.country}`);
    } catch (err) {
      setAreaMsg(err instanceof Error ? err.message : 'Could not detect location.');
    } finally {
      setDetecting(false);
    }
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaInput.trim()) return;
    setSavingArea(true);
    setAreaMsg(null);
    try {
      const countryVal = countryInput.trim() || 'Bangladesh';
      await updateProfileLocation({
        playerUid: myPlayerProfile?.uid,
        teamId: myTeam?.teamId,
        city: areaInput.trim(),
        country: countryVal,
        region: inferRegionFromCountry(countryVal),
      });
      setEditingArea(false);
      showActionToast(`Nearby area updated to ${areaInput.trim()}`);
    } catch (err) {
      setAreaMsg(err instanceof Error ? err.message : 'Failed to update area.');
    } finally {
      setSavingArea(false);
    }
  };

  const handleFriendAction = async (c: NearbyCandidate) => {
    const fId = getFriendshipId(currentUid, c.uid);
    const existing = friendshipMap[fId];
    if (existing?.status === 'pending' && existing.requesterUid === currentUid) {
      await cancelOrUnfriend(existing);
      showActionToast('Friend request cancelled. Still following.');
      return;
    }
    if (existing?.status === 'pending' && existing.recipientUid === currentUid) {
      await respondToFriendRequest({
        friendship: existing,
        decision: 'accepted',
        responderName: actorName,
        responderAvatar: actorAvatar,
      });
      showActionToast(`You and ${c.name} are now friends!`);
      return;
    }
    await sendFriendRequest({
      requesterUid: currentUid,
      requesterName: actorName,
      requesterAvatar: actorAvatar,
      recipientUid: c.uid,
      recipientName: c.name,
      recipientAvatar: c.avatarUrl,
      targetType: c.kind,
      targetId: c.targetId,
      existing,
    });
    showActionToast(`Friend request sent to ${c.name}!`);
  };

  if (suggestions.length === 0 && currentCity) {
    return null;
  }

  return (
    <section className="rounded-2xl glass-panel p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
              People & Teams Near You
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              {currentCity
                ? `Showing players & teams around ${currentCity}, ${currentCountry}`
                : 'Add your area/city to find nearby players & local squads'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEditingArea((v) => !v)}
            className="glass-control min-h-[34px] px-3 rounded-xl text-xs font-semibold text-sky-300 flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5" />
            {currentCity ? 'Change Area' : 'Set Your Area'}
          </button>
          {onSeeAllNearby && (
            <button
              type="button"
              onClick={onSeeAllNearby}
              className="min-h-[34px] px-2.5 text-xs font-semibold text-violet-400 hover:text-violet-300"
            >
              See all
            </button>
          )}
        </div>
      </div>

      {editingArea && (
        <form
          onSubmit={handleSaveArea}
          className="rounded-xl glass-surface p-3 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              value={areaInput}
              onChange={(e) => setAreaInput(e.target.value)}
              placeholder="Area / City (e.g. Mirpur, Dhaka)"
              className="sm:col-span-2 min-h-[40px] rounded-xl bg-[#080C16]/75 border border-white/10 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              required
            />
            <input
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
              placeholder="Country"
              className="min-h-[40px] rounded-xl bg-[#080C16]/75 border border-white/10 px-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-500"
              required
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleDetectArea}
              disabled={detecting}
              className="min-h-[36px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-medium text-sky-300 flex items-center gap-1.5"
            >
              <Crosshair className="w-3.5 h-3.5" />
              {detecting ? 'Detecting...' : 'Use Current Location'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingArea(false)}
                className="min-h-[36px] px-3 rounded-xl text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingArea}
                className="min-h-[36px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white"
              >
                {savingArea ? 'Saving...' : 'Save Area'}
              </button>
            </div>
          </div>
          {areaMsg && <p className="text-[11px] text-amber-300">{areaMsg}</p>}
        </form>
      )}

      {actionToast && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-300">
          {actionToast}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="flex gap-3 overflow-x-auto pb-1 snap-x no-scrollbar">
          {suggestions.map((c) => {
            const followKey = `${c.kind}_${c.targetId}`;
            const isFollowing = followingKeys.has(followKey);
            const friendship = friendshipMap[getFriendshipId(currentUid, c.uid)];
            const isIncoming =
              friendship?.status === 'pending' && friendship?.recipientUid === currentUid;
            const isOutgoing =
              friendship?.status === 'pending' && friendship?.requesterUid === currentUid;

            return (
              <article
                key={c.key}
                className="w-[205px] sm:w-[218px] shrink-0 snap-start rounded-2xl glass-surface overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-28 bg-gradient-to-br from-[#141D35] to-[#0B1020] overflow-hidden">
                    {c.avatarUrl ? (
                      <img
                        src={c.avatarUrl}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        onClick={() => onOpenAuthor(c.kind, c.uid, c.kind === 'team' ? c.targetId : undefined)}
                        className="w-full h-full object-cover cursor-pointer hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div
                        onClick={() => onOpenAuthor(c.kind, c.uid, c.kind === 'team' ? c.targetId : undefined)}
                        className="w-full h-full flex items-center justify-center cursor-pointer"
                      >
                        <MediaAvatar
                          src={c.avatarUrl}
                          alt={c.name}
                          size="lg"
                          variant={c.kind}
                        />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#080C16] via-transparent to-black/35 pointer-events-none" />

                    <button
                      type="button"
                      onClick={() => handleDismiss(c.key)}
                      aria-label={`Hide ${c.name}`}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-slate-200 flex items-center justify-center backdrop-blur-sm transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    {c.kind === 'team' && (
                      <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-sky-600/90 text-white flex items-center justify-center">
                        <Shield className="w-3 h-3" />
                      </span>
                    )}
                  </div>

                  <div className="px-3 pt-2.5 pb-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => onOpenAuthor(c.kind, c.uid, c.kind === 'team' ? c.targetId : undefined)}
                      className="flex items-center gap-1 text-left w-full"
                    >
                      <span className="font-display text-sm font-bold text-white truncate hover:text-violet-300">
                        {c.name}
                      </span>
                      {c.isVerified && <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                    </button>

                    <p className="text-[11px] font-medium text-emerald-400 flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{c.reasonLabel}</span>
                    </p>

                    <p className="text-[11px] text-slate-400 truncate">
                      {c.game} · {c.subtitle}
                    </p>
                  </div>
                </div>

                <div className="px-3 pb-3 pt-1 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleFriendAction(c)}
                    className={`w-full min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      isIncoming
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : isOutgoing
                        ? 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10'
                        : 'bg-sky-600 hover:bg-sky-500 text-white'
                    }`}
                  >
                    {isIncoming ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    {isIncoming ? 'Accept Request' : isOutgoing ? 'Requested' : 'Add Friend'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      toggleFollow({
                        followerUid: currentUid,
                        followerName: actorName,
                        followerAvatar: actorAvatar,
                        targetType: c.kind,
                        targetId: c.targetId,
                        targetOwnerUid: c.uid,
                        currentlyFollowing: isFollowing,
                      })
                    }
                    className="w-full min-h-[34px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/[0.08] text-xs font-medium text-slate-300"
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
