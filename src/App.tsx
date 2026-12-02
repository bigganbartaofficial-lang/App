import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  Bell,
  Compass,
  Flame,
  Home,
  MessageSquare,
  PlusSquare,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import {
  Conversation,
  DEFAULT_GAMES,
  GameCategory,
  HypeCall,
  NotificationItem,
  PlayerProfile,
  Post,
  Reaction,
  RecruitmentItem,
  TeamProfile,
  UserAccount,
} from './types/esports';
import { auth, db, logoutUser, PRIMARY_ADMIN_EMAIL } from './lib/firebase';
import {
  getTodayKey,
  markHypeCallSeen,
  openOrCreateConversation,
  recordProfileView,
  sendHypeCall,
  subscribeConversations,
  subscribeFollowing,
  subscribeGameCategories,
  subscribeIncomingHypeCalls,
  subscribeNotifications,
  subscribePlayerProfiles,
  subscribePosts,
  subscribeRecruitmentForUser,
  subscribeSavedPosts,
  subscribeTeamProfiles,
  subscribeUserAccount,
  subscribeUserReactions,
} from './lib/esportsService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthOnboarding } from './components/AuthOnboarding';
import { FeedView } from './components/FeedView';
import { DiscoverView } from './components/DiscoverView';
import { CreateModal } from './components/CreateModal';
import { MessagesView } from './components/MessagesView';
import { ProfileView } from './components/ProfileView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { AdminDashboard } from './components/AdminDashboard';
import { HypeCallModal, HypeCallToast } from './components/HypeCallOverlay';
import { MediaAvatar } from './components/MediaAvatar';

type NavTab = 'home' | 'discover' | 'messages' | 'profile' | 'admin';

function PlatformShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [accountLoaded, setAccountLoaded] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [createOpen, setCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  // Domain Collections
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [teams, setTeams] = useState<TeamProfile[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [hypeCalls, setHypeCalls] = useState<HypeCall[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [recruitmentItems, setRecruitmentItems] = useState<RecruitmentItem[]>([]);
  const [userReactions, setUserReactions] = useState<Record<string, Reaction>>({});
  const [followingKeys, setFollowingKeys] = useState<Set<string>>(new Set());
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [gameCategories, setGameCategories] = useState<GameCategory[]>([]);

  // Inspection / Modal states
  const [viewedProfile, setViewedProfile] = useState<
    { mode: 'player'; player: PlayerProfile } | { mode: 'team'; team: TeamProfile } | null
  >(null);
  const [hypeModalTarget, setHypeModalTarget] = useState<{
    targetType: 'player' | 'team';
    targetId: string;
    targetOwnerUid: string;
    targetName: string;
  } | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        if (user.email === PRIMARY_ADMIN_EMAIL) {
          setIsAdmin(true);
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', user.uid));
            setIsAdmin(adminSnap.exists());
          } catch {
            setIsAdmin(false);
          }
        }
      } else {
        setIsAdmin(false);
        setUserAccount(null);
        setAccountLoaded(false);
      }
    });
  }, []);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    setAccountLoaded(false);
    const unsub = subscribeUserAccount(firebaseUser.uid, (acc) => {
      setUserAccount(acc);
      setAccountLoaded(true);
    });
    return unsub;
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !userAccount) return;

    const uid = firebaseUser.uid;
    const unsubs = [
      subscribePlayerProfiles(setPlayers),
      subscribeTeamProfiles(setTeams),
      subscribePosts(setPosts),
      subscribeNotifications(uid, setNotifications),
      subscribeIncomingHypeCalls(uid, setHypeCalls),
      subscribeConversations(uid, setConversations),
      subscribeRecruitmentForUser(uid, setRecruitmentItems),
      subscribeUserReactions(uid, setUserReactions),
      subscribeFollowing(uid, setFollowingKeys),
      subscribeSavedPosts(uid, setSavedPostIds),
      subscribeGameCategories(setGameCategories),
    ];

    return () => unsubs.forEach((u) => u());
  }, [firebaseUser, userAccount]);

  const playersByUid = useMemo(() => {
    const map: Record<string, PlayerProfile> = {};
    players.forEach((p) => {
      map[p.uid] = p;
    });
    return map;
  }, [players]);

  const teamsById = useMemo(() => {
    const map: Record<string, TeamProfile> = {};
    teams.forEach((t) => {
      map[t.teamId] = t;
    });
    return map;
  }, [teams]);

  const myPlayerProfile = firebaseUser ? playersByUid[firebaseUser.uid] || null : null;
  const myTeam = useMemo(() => {
    if (!firebaseUser) return null;
    return teams.find((t) => t.managerUid === firebaseUser.uid) || null;
  }, [teams, firebaseUser]);

  const gameOptions = useMemo(() => {
    const active = gameCategories.filter((g) => g.active).map((g) => g.name);
    return active.length > 0 ? active : DEFAULT_GAMES;
  }, [gameCategories]);

  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const unreadMessages = useMemo(() => {
    if (!firebaseUser) return 0;
    return conversations.reduce((sum, c) => {
      return sum + (c.participantA === firebaseUser.uid ? c.unreadForA || 0 : c.unreadForB || 0);
    }, 0);
  }, [conversations, firebaseUser]);

  const unseenHypeCall = hypeCalls.find((c) => !c.seen) || null;
  const todayKey = getTodayKey();
  const usedHypeToday =
    userAccount?.lastHypeCallDate === todayKey ? userAccount.dailyHypeCallCount || 0 : 0;
  const remainingHypeToday = Math.max(0, 5 - usedHypeToday);

  const actorName =
    myPlayerProfile?.ign ||
    myTeam?.teamName ||
    userAccount?.displayName ||
    firebaseUser?.displayName ||
    'Member';
  const actorHandle = myPlayerProfile?.username || myTeam?.teamUsername || 'member';
  const actorAvatar = myPlayerProfile?.avatarUrl || myTeam?.logoUrl || userAccount?.photoUrl;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#06080F] flex items-center justify-center">
        <div className="space-y-3 text-center">
          <div className="w-10 h-10 rounded-xl bg-violet-600/20 border border-violet-500/40 mx-auto animate-pulse" />
          <p className="font-display text-sm text-slate-400">Initializing STRIKR...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || (accountLoaded && !userAccount)) {
    return (
      <AuthOnboarding
        firebaseUser={firebaseUser}
        needsProfileSetup={Boolean(firebaseUser && firebaseUser.emailVerified && accountLoaded && !userAccount)}
        existingAccountType={userAccount?.accountType}
        gameOptions={gameOptions}
        onCompleted={() => {}}
      />
    );
  }

  if (!accountLoaded || !userAccount) {
    return (
      <div className="min-h-screen bg-[#06080F] flex items-center justify-center">
        <p className="font-display text-sm text-slate-400">Loading your esports profile...</p>
      </div>
    );
  }

  if (userAccount.status === 'suspended' || myPlayerProfile?.isSuspended || myTeam?.isSuspended) {
    return (
      <div className="min-h-screen bg-[#06080F] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-[#111625] border border-rose-500/30 p-6 text-center space-y-4">
          <h2 className="font-display text-xl font-bold text-rose-400">Account Suspended</h2>
          <p className="text-sm text-slate-300">
            Your account access has been restricted by platform moderation. Contact support if you believe this is an error.
          </p>
          <button
            type="button"
            onClick={() => logoutUser()}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleOpenAuthor = (authorType: 'player' | 'team', authorUid: string, teamId?: string) => {
    if (authorType === 'team' && teamId && teamsById[teamId]) {
      setViewedProfile({ mode: 'team', team: teamsById[teamId] });
      return;
    }
    const p = playersByUid[authorUid];
    if (p) {
      recordProfileView(p.uid);
      setViewedProfile({ mode: 'player', player: p });
      return;
    }
    const t = teams.find((tm) => tm.managerUid === authorUid);
    if (t) {
      setViewedProfile({ mode: 'team', team: t });
    }
  };

  const handleMessageUser = async (
    otherUid: string,
    name: string,
    avatar?: string,
    role?: string
  ) => {
    if (otherUid === firebaseUser.uid) return;
    const convId = await openOrCreateConversation({
      myUid: firebaseUser.uid,
      myMeta: {
        name: actorName,
        avatar: actorAvatar,
        role: userAccount.accountType === 'manager' ? 'Team Manager' : myPlayerProfile?.preferredRole || 'Player',
      },
      otherUid,
      otherMeta: { name, avatar, role },
    });
    setViewedProfile(null);
    setActiveConvId(convId);
    setActiveTab('messages');
  };

  const handleNavigateNotification = (notif: NotificationItem) => {
    if (notif.type === 'message' && notif.targetId) {
      setActiveConvId(notif.targetId);
      setActiveTab('messages');
    } else if (notif.type === 'team_invite' || notif.type === 'recruitment_apply' || notif.type === 'recruitment_update') {
      setActiveTab('profile');
    } else if (notif.targetType === 'player' && notif.targetId && playersByUid[notif.targetId]) {
      setViewedProfile({ mode: 'player', player: playersByUid[notif.targetId] });
    } else if (notif.targetType === 'team' && notif.targetId && teamsById[notif.targetId]) {
      setViewedProfile({ mode: 'team', team: teamsById[notif.targetId] });
    } else {
      setActiveTab('home');
    }
  };

  return (
    <div className="min-h-screen bg-[#06080F] text-slate-100 pb-20 lg:pb-8">
      {/* Live Hype Call Shockwave Alert */}
      <HypeCallToast call={unseenHypeCall} onDismiss={(id) => markHypeCallSeen(id)} />

      {/* Top Navigation Bar (Three-Zone Contract, Compact <= 56px on Mobile) */}
      <header className="sticky top-0 z-30 h-14 bg-[#0B0F1A]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            STRIKR
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`whitespace-nowrap shrink-0 hover:text-white transition-colors ${
                activeTab === 'home' ? 'text-white underline underline-offset-8 decoration-violet-500 decoration-2' : ''
              }`}
            >
              Feed
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('discover')}
              className={`whitespace-nowrap shrink-0 hover:text-white transition-colors ${
                activeTab === 'discover' ? 'text-white underline underline-offset-8 decoration-violet-500 decoration-2' : ''
              }`}
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`whitespace-nowrap shrink-0 hover:text-white transition-colors ${
                activeTab === 'messages' ? 'text-white underline underline-offset-8 decoration-violet-500 decoration-2' : ''
              }`}
            >
              Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`whitespace-nowrap shrink-0 hover:text-white transition-colors ${
                activeTab === 'profile' ? 'text-white underline underline-offset-8 decoration-violet-500 decoration-2' : ''
              }`}
            >
              {userAccount.accountType === 'manager' ? 'My Team' : 'My Profile'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`whitespace-nowrap shrink-0 hover:text-white transition-colors ${
                  activeTab === 'admin' ? 'text-violet-400 underline underline-offset-8 decoration-violet-500 decoration-2' : 'text-violet-300'
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                aria-label="Admin Dashboard"
                className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label="Open notifications"
              className="relative min-h-[40px] min-w-[40px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center justify-center gap-2 text-slate-200 whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4" />
              <span className="hidden sm:inline text-xs font-medium">Alerts</span>
              {unreadNotifs > 0 && (
                <span className="font-mono text-[11px] font-bold text-rose-400 tabular-nums">
                  {unreadNotifs}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Navigation & Identity Rail (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 space-y-4">
          <div className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 space-y-4 sticky top-20">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="w-full flex items-center gap-3 text-left"
            >
              <MediaAvatar
                src={actorAvatar}
                alt={actorName}
                size="md"
                variant={userAccount.accountType === 'manager' ? 'team' : 'player'}
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-white truncate">{actorName}</p>
                <p className="text-xs text-slate-400 truncate">
                  {userAccount.accountType === 'manager' ? 'Team Manager' : myPlayerProfile?.preferredRole || 'Player'}
                </p>
              </div>
            </button>

            <div className="space-y-1 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                  activeTab === 'home' ? 'bg-violet-600/20 text-white' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Home className="w-4 h-4 text-violet-400" /> Home Feed
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('discover')}
                className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                  activeTab === 'discover' ? 'bg-violet-600/20 text-white' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <Compass className="w-4 h-4 text-sky-400" /> Discover Talent
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 text-slate-300 hover:bg-white/5 transition-colors"
              >
                <PlusSquare className="w-4 h-4 text-emerald-400" /> Create Post / Reel
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center justify-between transition-colors ${
                  activeTab === 'messages' ? 'bg-violet-600/20 text-white' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-3">
                  <MessageSquare className="w-4 h-4 text-sky-400" /> Messages
                </span>
                {unreadMessages > 0 && (
                  <span className="font-mono text-xs font-bold text-violet-400">{unreadMessages}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                  activeTab === 'profile' ? 'bg-violet-600/20 text-white' : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <UserIcon className="w-4 h-4 text-violet-400" />
                {userAccount.accountType === 'manager' ? 'Team & Roster' : 'Player Profile'}
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`w-full min-h-[42px] px-3 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors ${
                    activeTab === 'admin' ? 'bg-violet-600/20 text-white' : 'text-violet-300 hover:bg-white/5'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-violet-400" /> Admin Panel
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Primary Content Column */}
        <main className={activeTab === 'messages' || activeTab === 'discover' || activeTab === 'admin' ? 'lg:col-span-9' : 'lg:col-span-9 xl:col-span-6'}>
          {activeTab === 'home' && (
            <FeedView
              posts={posts}
              currentUid={firebaseUser.uid}
              actorName={actorName}
              actorHandle={actorHandle}
              actorAvatar={actorAvatar}
              isAdmin={isAdmin}
              userReactions={userReactions}
              followingKeys={followingKeys}
              savedPostIds={savedPostIds}
              onOpenAuthor={handleOpenAuthor}
              onOpenCreate={() => setCreateOpen(true)}
              playersByUid={playersByUid}
              teamsById={teamsById}
            />
          )}

          {activeTab === 'discover' && (
            <DiscoverView
              currentUid={firebaseUser.uid}
              accountType={userAccount.accountType}
              actorName={actorName}
              actorAvatar={actorAvatar}
              myPlayerProfile={myPlayerProfile}
              myTeam={myTeam}
              players={players}
              teams={teams}
              gameOptions={gameOptions}
              followingKeys={followingKeys}
              onSelectPlayer={(p) => {
                recordProfileView(p.uid);
                setViewedProfile({ mode: 'player', player: p });
              }}
              onSelectTeam={(t) => setViewedProfile({ mode: 'team', team: t })}
              onMessageUser={handleMessageUser}
              onHypeCall={(target) => setHypeModalTarget(target)}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesView
              currentUid={firebaseUser.uid}
              myName={actorName}
              myAvatar={actorAvatar}
              myRole={userAccount.accountType === 'manager' ? 'Team Manager' : myPlayerProfile?.preferredRole || 'Player'}
              conversations={conversations}
              activeConvId={activeConvId}
              onSelectConv={setActiveConvId}
              playersByUid={playersByUid}
              teams={teams}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              mode={userAccount.accountType === 'manager' ? 'team' : 'player'}
              player={myPlayerProfile}
              team={myTeam}
              currentUid={firebaseUser.uid}
              actorName={actorName}
              actorAvatar={actorAvatar}
              myPlayerProfile={myPlayerProfile}
              myTeam={myTeam}
              followingKeys={followingKeys}
              userReactions={userReactions}
              recruitmentItems={recruitmentItems}
              gameOptions={gameOptions}
              isOwnProfile={true}
              onMessageUser={handleMessageUser}
              onHypeCall={(target) => setHypeModalTarget(target)}
              onOpenCreate={() => setCreateOpen(true)}
            />
          )}

          {activeTab === 'admin' && isAdmin && <AdminDashboard adminUid={firebaseUser.uid} />}
        </main>

        {/* Right Contextual Rail on Home & Profile (Desktop XL) */}
        {(activeTab === 'home' || activeTab === 'profile') && (
          <aside className="hidden xl:block xl:col-span-3 space-y-4">
            <div className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-400 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" /> Daily Hype Calls
                </span>
                <span className="font-mono text-xs text-white tabular-nums">{remainingHypeToday} / 5 left</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Send high-priority Hype Calls to top free agents or recruiting rosters to stand out immediately.
              </p>
            </div>

            <div className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">Actively Recruiting</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('discover')}
                  className="text-xs text-sky-400 hover:text-sky-300"
                >
                  View all
                </button>
              </div>
              {teams.filter((t) => t.isRecruiting).length === 0 ? (
                <p className="text-xs text-slate-500">No recruiting teams listed yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {teams
                    .filter((t) => t.isRecruiting)
                    .slice(0, 4)
                    .map((t) => (
                      <button
                        key={t.teamId}
                        type="button"
                        onClick={() => setViewedProfile({ mode: 'team', team: t })}
                        className="w-full flex items-center gap-3 text-left hover:bg-white/[0.04] p-1.5 rounded-xl transition-colors"
                      >
                        <MediaAvatar src={t.logoUrl} alt={t.teamName} size="sm" variant="team" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{t.teamName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {t.gameCategory} · {t.region}
                          </p>
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile 5-Section Bottom Navigation Bar */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0B0F1A]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center"
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'home' ? 'text-violet-400' : 'text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-medium">Home</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('discover')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'discover' ? 'text-violet-400' : 'text-slate-400'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span className="text-[10px] font-medium">Discover</span>
        </button>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          aria-label="Create Post"
          className="min-h-[44px] flex flex-col items-center justify-center"
        >
          <span className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-lg shadow-violet-600/30">
            <PlusSquare className="w-5 h-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('messages')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'messages' ? 'text-violet-400' : 'text-slate-400'
          }`}
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-[10px] font-medium">Messages</span>
          {unreadMessages > 0 && (
            <span className="absolute top-1.5 right-4 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
              {unreadMessages}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
            activeTab === 'profile' ? 'text-violet-400' : 'text-slate-400'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span className="text-[10px] font-medium">Profile</span>
        </button>
      </nav>

      {/* Modals & Drawers */}
      <CreateModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        authorUid={firebaseUser.uid}
        playerProfile={myPlayerProfile}
        myTeam={myTeam}
        gameOptions={gameOptions}
        onCreated={() => setActiveTab('home')}
      />

      <NotificationsDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        userAccount={userAccount}
        onNavigateTarget={handleNavigateNotification}
      />

      <HypeCallModal
        target={hypeModalTarget}
        remainingToday={remainingHypeToday}
        onClose={() => setHypeModalTarget(null)}
        onSend={async (message) => {
          if (!hypeModalTarget) return;
          await sendHypeCall({
            senderUser: userAccount,
            senderName: actorName,
            senderAvatar: actorAvatar,
            targetType: hypeModalTarget.targetType,
            targetId: hypeModalTarget.targetId,
            targetOwnerUid: hypeModalTarget.targetOwnerUid,
            targetName: hypeModalTarget.targetName,
            message,
          });
        }}
      />

      {viewedProfile && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm overflow-y-auto p-4 sm:p-6">
          <div className="max-w-3xl mx-auto my-4">
            <ProfileView
              mode={viewedProfile.mode}
              player={viewedProfile.mode === 'player' ? viewedProfile.player : null}
              team={viewedProfile.mode === 'team' ? viewedProfile.team : null}
              currentUid={firebaseUser.uid}
              actorName={actorName}
              actorAvatar={actorAvatar}
              myPlayerProfile={myPlayerProfile}
              myTeam={myTeam}
              followingKeys={followingKeys}
              userReactions={userReactions}
              recruitmentItems={recruitmentItems}
              gameOptions={gameOptions}
              isOwnProfile={false}
              onMessageUser={handleMessageUser}
              onHypeCall={(target) => {
                setViewedProfile(null);
                setHypeModalTarget(target);
              }}
              onOpenCreate={() => setCreateOpen(true)}
              onCloseModal={() => setViewedProfile(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PlatformShell />
    </ErrorBoundary>
  );
}
