import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError } from './firebase';
import {
  AccountType,
  ASSETS,
  ChatMessage,
  CompetitiveLevel,
  Conversation,
  EMPTY_HYPE_BREAKDOWN,
  Friendship,
  GameCategory,
  HypeBreakdown,
  HypeCall,
  HypeReactionKey,
  NotificationItem,
  OperationType,
  ParticipantMeta,
  PlayerAvailability,
  PlayerProfile,
  Post,
  PostComment,
  PostKind,
  Reaction,
  RecruitmentItem,
  ReportItem,
  RosterRole,
  SharedPostPayload,
  SocialLinks,
  TeamMember,
  TeamProfile,
  UserAccount,
} from '../types/esports';

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_.]/g, '_').slice(0, 36);
  return cleaned.length >= 2 ? cleaned : `player_${Date.now().toString(36)}`;
}

export function getConvId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function formatRelativeTime(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'Just now';
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(ms).toLocaleDateString();
}

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

// ==================== USER ACCOUNT ====================

export function subscribeUserAccount(uid: string, cb: (acc: UserAccount | null) => void) {
  const ref = doc(db, 'users', uid);
  return onSnapshot(
    ref,
    (snap) => {
      cb(snap.exists() ? (snap.data() as UserAccount) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
  );
}

export async function createUserAccount(params: {
  uid: string;
  email: string;
  accountType: AccountType;
  displayName?: string;
  photoUrl?: string;
}): Promise<void> {
  const path = `users/${params.uid}`;
  try {
    const payload: Record<string, unknown> = {
      uid: params.uid,
      email: params.email.slice(0, 200),
      accountType: params.accountType,
      status: 'active',
      displayName: (params.displayName || 'Esports User').slice(0, 80),
      dailyHypeCallCount: 0,
      lastHypeCallDate: getTodayKey(),
      blockedUserIds: [],
      notifyFollowers: true,
      notifyHype: true,
      notifyMessages: true,
      notifyRecruitment: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.photoUrl) {
      payload.photoUrl = params.photoUrl.slice(0, 500);
    }
    await setDoc(doc(db, 'users', params.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateNotificationSettings(
  uid: string,
  settings: {
    notifyFollowers: boolean;
    notifyHype: boolean;
    notifyMessages: boolean;
    notifyRecruitment: boolean;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ==================== PLAYER PROFILES ====================

export function subscribePlayerProfiles(cb: (players: PlayerProfile[]) => void, includeSuspended = false) {
  const q = includeSuspended
    ? query(collection(db, 'playerProfiles'), limit(120))
    : query(collection(db, 'playerProfiles'), where('isSuspended', '==', false), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as PlayerProfile);
      items.sort((a, b) => (b.hypeScore || 0) - (a.hypeScore || 0));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'playerProfiles')
  );
}

export async function savePlayerProfile(
  uid: string,
  input: {
    displayName: string;
    ign: string;
    username: string;
    avatarUrl?: string;
    coverUrl?: string;
    primaryGame: string;
    games?: string[];
    uidInGame?: string;
    currentTeamId?: string;
    currentTeamName?: string;
    previousTeams?: string[];
    preferredRole: string;
    competitiveLevel: CompetitiveLevel;
    experienceYears?: string;
    availability: PlayerAvailability;
    preferredTeamType?: string;
    achievements?: string[];
    tournamentHistory?: string[];
    country: string;
    city?: string;
    region: string;
    bio?: string;
    socialLinks?: SocialLinks;
  },
  isNew: boolean
): Promise<void> {
  const path = `playerProfiles/${uid}`;
  try {
    const cleanLinks: SocialLinks = {};
    if (input.socialLinks?.discord) cleanLinks.discord = input.socialLinks.discord.slice(0, 120);
    if (input.socialLinks?.twitch) cleanLinks.twitch = input.socialLinks.twitch.slice(0, 200);
    if (input.socialLinks?.youtube) cleanLinks.youtube = input.socialLinks.youtube.slice(0, 200);
    if (input.socialLinks?.x) cleanLinks.x = input.socialLinks.x.slice(0, 200);
    if (input.socialLinks?.instagram) cleanLinks.instagram = input.socialLinks.instagram.slice(0, 200);

    const baseData: Record<string, unknown> = {
      displayName: input.displayName.trim().slice(0, 80) || 'Pro Player',
      ign: input.ign.trim().slice(0, 40) || 'PlayerOne',
      username: sanitizeUsername(input.username),
      avatarUrl: (input.avatarUrl || ASSETS.avatarAce).slice(0, 500),
      coverUrl: (input.coverUrl || ASSETS.arenaHero).slice(0, 500),
      primaryGame: input.primaryGame.slice(0, 60) || 'Valorant',
      games: (input.games || [input.primaryGame]).slice(0, 10).map((g) => g.slice(0, 60)),
      uidInGame: (input.uidInGame || '').slice(0, 60),
      currentTeamId: (input.currentTeamId || '').slice(0, 128),
      currentTeamName: (input.currentTeamName || '').slice(0, 80),
      previousTeams: (input.previousTeams || []).slice(0, 10).map((t) => t.slice(0, 60)),
      preferredRole: input.preferredRole.slice(0, 40) || 'Rusher / Entry',
      competitiveLevel: input.competitiveLevel,
      experienceYears: (input.experienceYears || '1-2 Years').slice(0, 30),
      availability: input.availability,
      preferredTeamType: (input.preferredTeamType || 'Competitive Org').slice(0, 40),
      achievements: (input.achievements || []).slice(0, 15).map((a) => a.slice(0, 120)),
      tournamentHistory: (input.tournamentHistory || []).slice(0, 15).map((t) => t.slice(0, 120)),
      country: input.country.trim().slice(0, 60) || 'Global',
      city: (input.city || '').trim().slice(0, 80),
      region: input.region.trim().slice(0, 40) || 'South Asia',
      bio: (input.bio || '').slice(0, 600),
      socialLinks: cleanLinks,
      onlineStatus: 'online',
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(doc(db, 'playerProfiles', uid), {
        uid,
        ...baseData,
        followersCount: 0,
        postsCount: 0,
        hypeScore: 0,
        profileViews: 0,
        hypeCallsReceived: 0,
        isVerified: false,
        isSuspended: false,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'playerProfiles', uid), baseData);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateProfileLocation(opts: {
  playerUid?: string;
  teamId?: string;
  city: string;
  country?: string;
  region?: string;
}): Promise<void> {
  const cleanCity = opts.city.trim().slice(0, 80);
  const cleanCountry = opts.country?.trim().slice(0, 60);
  const cleanRegion = opts.region?.trim().slice(0, 40);

  if (opts.playerUid) {
    const path = `playerProfiles/${opts.playerUid}`;
    try {
      const payload: Record<string, unknown> = {
        city: cleanCity,
        updatedAt: serverTimestamp(),
      };
      if (cleanCountry && cleanCountry.length >= 2) payload.country = cleanCountry;
      if (cleanRegion && cleanRegion.length >= 2) payload.region = cleanRegion;
      await updateDoc(doc(db, 'playerProfiles', opts.playerUid), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  if (opts.teamId) {
    const path = `teamProfiles/${opts.teamId}`;
    try {
      const payload: Record<string, unknown> = {
        city: cleanCity,
        updatedAt: serverTimestamp(),
      };
      if (cleanCountry && cleanCountry.length >= 2) payload.country = cleanCountry;
      if (cleanRegion && cleanRegion.length >= 2) payload.region = cleanRegion;
      await updateDoc(doc(db, 'teamProfiles', opts.teamId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }
}

export async function recordProfileView(playerId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'playerProfiles', playerId), {
      profileViews: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal metric increment
  }
}

// ==================== TEAM PROFILES & ROSTERS ====================

export function subscribeTeamProfiles(cb: (teams: TeamProfile[]) => void, includeSuspended = false) {
  const q = includeSuspended
    ? query(collection(db, 'teamProfiles'), limit(100))
    : query(collection(db, 'teamProfiles'), where('isSuspended', '==', false), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as TeamProfile);
      items.sort((a, b) => (b.hypeScore || 0) - (a.hypeScore || 0));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'teamProfiles')
  );
}

export function subscribeTeamMembers(teamId: string, cb: (members: TeamMember[]) => void) {
  const q = query(collection(db, 'teamProfiles', teamId, 'members'), where('teamId', '==', teamId), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as TeamMember);
      const order: Record<RosterRole, number> = { owner: 0, manager: 1, main: 2, substitute: 3 };
      items.sort((a, b) => (order[a.rosterRole] ?? 9) - (order[b.rosterRole] ?? 9));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `teamProfiles/${teamId}/members`)
  );
}

export async function saveTeamProfile(
  teamId: string,
  managerUid: string,
  input: {
    managerName: string;
    teamName: string;
    teamUsername: string;
    orgName: string;
    logoUrl?: string;
    coverUrl?: string;
    gameCategory: string;
    description?: string;
    city?: string;
    country?: string;
    region: string;
    establishedDate?: string;
    socialLinks?: SocialLinks;
    achievements?: string[];
    tournamentResults?: string[];
    isRecruiting: boolean;
    requiredRoles?: string[];
    competitiveLevel: CompetitiveLevel;
  },
  isNew: boolean
): Promise<void> {
  const path = `teamProfiles/${teamId}`;
  try {
    const cleanLinks: SocialLinks = {};
    if (input.socialLinks?.discord) cleanLinks.discord = input.socialLinks.discord.slice(0, 120);
    if (input.socialLinks?.twitch) cleanLinks.twitch = input.socialLinks.twitch.slice(0, 200);
    if (input.socialLinks?.youtube) cleanLinks.youtube = input.socialLinks.youtube.slice(0, 200);
    if (input.socialLinks?.x) cleanLinks.x = input.socialLinks.x.slice(0, 200);
    if (input.socialLinks?.instagram) cleanLinks.instagram = input.socialLinks.instagram.slice(0, 200);

    const baseData: Record<string, unknown> = {
      managerName: input.managerName.trim().slice(0, 80) || 'Team Manager',
      teamName: input.teamName.trim().slice(0, 80) || 'Pro Squad',
      teamUsername: sanitizeUsername(input.teamUsername),
      orgName: input.orgName.trim().slice(0, 80) || 'Esports Org',
      logoUrl: (input.logoUrl || ASSETS.teamLogoValkyrie).slice(0, 500),
      coverUrl: (input.coverUrl || ASSETS.teamCover).slice(0, 500),
      gameCategory: input.gameCategory.slice(0, 60) || 'Valorant',
      description: (input.description || '').slice(0, 800),
      city: (input.city || '').trim().slice(0, 80),
      country: (input.country || '').trim().slice(0, 60),
      region: input.region.slice(0, 40) || 'South Asia',
      establishedDate: (input.establishedDate || '2026').slice(0, 30),
      socialLinks: cleanLinks,
      achievements: (input.achievements || []).slice(0, 15).map((a) => a.slice(0, 120)),
      tournamentResults: (input.tournamentResults || []).slice(0, 15).map((r) => r.slice(0, 120)),
      isRecruiting: Boolean(input.isRecruiting),
      requiredRoles: (input.requiredRoles || []).slice(0, 8).map((r) => r.slice(0, 40)),
      competitiveLevel: input.competitiveLevel,
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(doc(db, 'teamProfiles', teamId), {
        teamId,
        managerUid,
        ...baseData,
        followersCount: 0,
        hypeScore: 0,
        hypeCallsReceived: 0,
        isVerified: false,
        isSuspended: false,
        createdAt: serverTimestamp(),
      });
      // Automatically add manager to team roster
      const memberId = makeId('mbr');
      await setDoc(doc(db, 'teamProfiles', teamId, 'members', memberId), {
        memberId,
        teamId,
        userId: managerUid,
        displayName: baseData.managerName,
        ign: baseData.managerName,
        avatarUrl: baseData.logoUrl,
        rosterRole: 'manager',
        inGameRole: 'Team Manager',
        addedByUid: managerUid,
        joinedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'teamProfiles', teamId), baseData);
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function addTeamMember(
  teamId: string,
  addedByUid: string,
  member: {
    userId?: string;
    displayName: string;
    ign: string;
    avatarUrl?: string;
    rosterRole: RosterRole;
    inGameRole?: string;
  }
): Promise<void> {
  const memberId = makeId('mbr');
  const path = `teamProfiles/${teamId}/members/${memberId}`;
  try {
    await setDoc(doc(db, 'teamProfiles', teamId, 'members', memberId), {
      memberId,
      teamId,
      userId: (member.userId || '').slice(0, 128),
      displayName: member.displayName.trim().slice(0, 80),
      ign: member.ign.trim().slice(0, 40),
      avatarUrl: (member.avatarUrl || ASSETS.avatarAce).slice(0, 500),
      rosterRole: member.rosterRole,
      inGameRole: (member.inGameRole || 'Main Roster').slice(0, 40),
      addedByUid,
      joinedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeTeamMember(teamId: string, memberId: string): Promise<void> {
  const path = `teamProfiles/${teamId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'teamProfiles', teamId, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ==================== POSTS, REELS & COMMENTS ====================

export function subscribePosts(cb: (posts: Post[]) => void, includeRemoved = false) {
  const q = includeRemoved
    ? query(collection(db, 'posts'), limit(100))
    : query(collection(db, 'posts'), where('isRemoved', '==', false), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as Post);
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
  );
}

export async function createPost(input: {
  authorUid: string;
  authorType: 'player' | 'team';
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  authorVerified: boolean;
  teamId?: string;
  postKind: PostKind;
  game: string;
  title?: string;
  content: string;
  mediaUrl?: string;
  mediaType: 'none' | 'image' | 'video';
  recruitmentRole?: string;
  recruitmentRegion?: string;
}): Promise<string> {
  const postId = makeId('post');
  const path = `posts/${postId}`;
  try {
    const payload: Record<string, unknown> = {
      postId,
      authorUid: input.authorUid,
      authorType: input.authorType,
      authorName: input.authorName.slice(0, 80),
      authorHandle: input.authorHandle.slice(0, 50),
      authorAvatar: (input.authorAvatar || '').slice(0, 500),
      authorVerified: Boolean(input.authorVerified),
      teamId: (input.teamId || '').slice(0, 128),
      postKind: input.postKind,
      game: input.game.slice(0, 60),
      title: (input.title || '').slice(0, 140),
      content: input.content.trim().slice(0, 2000),
      mediaUrl: (input.mediaUrl || '').slice(0, 500),
      mediaType: input.mediaType,
      recruitmentRole: (input.recruitmentRole || '').slice(0, 40),
      recruitmentRegion: (input.recruitmentRegion || '').slice(0, 40),
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      hypeBreakdown: EMPTY_HYPE_BREAKDOWN(),
      isRemoved: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'posts', postId), payload);

    if (input.authorType === 'player') {
      await updateDoc(doc(db, 'playerProfiles', input.authorUid), {
        postsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return postId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deletePost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function sharePost(postId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function getPostById(postId: string): Promise<Post | null> {
  try {
    const snap = await getDoc(doc(db, 'posts', postId));
    if (!snap.exists()) return null;
    const data = snap.data() as Post;
    return data.isRemoved ? null : data;
  } catch {
    return null;
  }
}

export function subscribeComments(postId: string, cb: (comments: PostComment[]) => void) {
  const q = query(collection(db, 'posts', postId, 'comments'), where('postId', '==', postId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as PostComment);
      items.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments`)
  );
}

export async function addComment(params: {
  post: Post;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  text: string;
  parentCommentId?: string;
  replyToName?: string;
  parentAuthorUid?: string;
}): Promise<void> {
  const commentId = makeId('cmt');
  const path = `posts/${params.post.postId}/comments/${commentId}`;
  try {
    const payload: Record<string, unknown> = {
      commentId,
      postId: params.post.postId,
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 80),
      authorHandle: params.authorHandle.slice(0, 50),
      authorAvatar: (params.authorAvatar || '').slice(0, 500),
      text: params.text.trim().slice(0, 800),
      createdAt: serverTimestamp(),
    };
    if (params.parentCommentId) payload.parentCommentId = params.parentCommentId.slice(0, 128);
    if (params.replyToName) payload.replyToName = params.replyToName.slice(0, 80);

    await setDoc(doc(db, 'posts', params.post.postId, 'comments', commentId), payload);
    await updateDoc(doc(db, 'posts', params.post.postId), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    const notifyTarget = params.parentAuthorUid || params.post.authorUid;
    if (notifyTarget && notifyTarget !== params.authorUid) {
      await createNotification({
        recipientUid: notifyTarget,
        actorUid: params.authorUid,
        actorName: params.authorName,
        actorAvatar: params.authorAvatar,
        type: params.parentCommentId ? 'reply' : 'comment',
        title: params.parentCommentId ? 'New Reply' : 'New Comment',
        body: `${params.authorName}: "${params.text.trim().slice(0, 90)}"`,
        targetType: 'post',
        targetId: params.post.postId,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ==================== HYPE REACTIONS ====================

export function subscribeUserReactions(uid: string, cb: (map: Record<string, Reaction>) => void) {
  const q = query(collection(db, 'reactions'), where('userId', '==', uid), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, Reaction> = {};
      snap.docs.forEach((d) => {
        const r = d.data() as Reaction;
        map[`${r.targetType}_${r.targetId}`] = r;
      });
      cb(map);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'reactions')
  );
}

const inFlightReactionLocks = new Set<string>();

export async function toggleHypeReaction(params: {
  targetType: 'post' | 'reel' | 'player' | 'team';
  targetId: string;
  targetOwnerUid: string;
  userId: string;
  actorName: string;
  actorAvatar?: string;
  reactionType: HypeReactionKey;
  currentReaction?: Reaction;
  currentBreakdown?: HypeBreakdown;
}): Promise<void> {
  const reactionId = `${params.targetType}_${params.targetId}_${params.userId}`;
  if (inFlightReactionLocks.has(reactionId)) return;
  inFlightReactionLocks.add(reactionId);

  const path = `reactions/${reactionId}`;
  try {
    const reactionRef = doc(db, 'reactions', reactionId);
    const targetCol =
      params.targetType === 'post' || params.targetType === 'reel'
        ? 'posts'
        : params.targetType === 'player'
        ? 'playerProfiles'
        : 'teamProfiles';
    const targetRef = doc(db, targetCol, params.targetId);

    const { removed } = await runTransaction(db, async (tx) => {
      const reactionSnap = await tx.get(reactionRef);
      const targetSnap = await tx.get(targetRef);
      if (!targetSnap.exists()) {
        throw new Error('Target no longer exists.');
      }

      const existingReaction = reactionSnap.exists() ? (reactionSnap.data() as Reaction) : undefined;
      const isRemoving = Boolean(existingReaction);

      if (params.targetType === 'post' || params.targetType === 'reel') {
        const postData = targetSnap.data() as Post;
        const nextBreakdown: HypeBreakdown = {
          ...EMPTY_HYPE_BREAKDOWN(),
          ...(postData.hypeBreakdown || {}),
        };
        if (existingReaction) {
          const prevKey = existingReaction.reactionType;
          nextBreakdown[prevKey] = Math.max(0, (nextBreakdown[prevKey] || 0) - 1);
          tx.delete(reactionRef);
        } else {
          nextBreakdown[params.reactionType] = (nextBreakdown[params.reactionType] || 0) + 1;
          tx.set(reactionRef, {
            reactionId,
            targetType: params.targetType,
            targetId: params.targetId,
            userId: params.userId,
            reactionType: params.reactionType,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const total = Object.values(nextBreakdown).reduce((a, b) => a + b, 0);

        tx.update(targetRef, {
          likesCount: total,
          hypeBreakdown: nextBreakdown,
          updatedAt: serverTimestamp(),
        });
      } else {
        const delta = isRemoving ? -1 : 1;
        const currentScore = Number((targetSnap.data() as { hypeScore?: number }).hypeScore || 0);

        if (existingReaction) {
          tx.delete(reactionRef);
        } else {
          tx.set(reactionRef, {
            reactionId,
            targetType: params.targetType,
            targetId: params.targetId,
            userId: params.userId,
            reactionType: params.reactionType,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        tx.update(targetRef, {
          hypeScore: Math.max(0, currentScore + delta),
          updatedAt: serverTimestamp(),
        });
      }

      return { removed: isRemoving };
    });

    if (!removed && params.targetOwnerUid && params.targetOwnerUid !== params.userId) {
      await createNotification({
        recipientUid: params.targetOwnerUid,
        actorUid: params.userId,
        actorName: params.actorName,
        actorAvatar: params.actorAvatar,
        type: 'reaction',
        title: 'HYPE Reaction',
        body: `${params.actorName} sent 🔥 Hype!`,
        targetType: params.targetType,
        targetId: params.targetId,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  } finally {
    inFlightReactionLocks.delete(reactionId);
  }
}

// ==================== FOLLOWERS & SAVED POSTS ====================

export function subscribeFollowing(uid: string, cb: (keys: Set<string>) => void) {
  const q = query(collection(db, 'followers'), where('followerUid', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const s = new Set<string>();
      snap.docs.forEach((d) => {
        const data = d.data() as { targetType: string; targetId: string };
        s.add(`${data.targetType}_${data.targetId}`);
      });
      cb(s);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'followers')
  );
}

export async function toggleFollow(params: {
  followerUid: string;
  followerName: string;
  followerAvatar?: string;
  targetType: 'player' | 'team';
  targetId: string;
  targetOwnerUid: string;
  currentlyFollowing: boolean;
}): Promise<void> {
  const followId = `${params.followerUid}_${params.targetType}_${params.targetId}`;
  const path = `followers/${followId}`;
  try {
    if (params.currentlyFollowing) {
      await deleteDoc(doc(db, 'followers', followId));
    } else {
      await setDoc(doc(db, 'followers', followId), {
        followId,
        followerUid: params.followerUid,
        targetType: params.targetType,
        targetId: params.targetId,
        createdAt: serverTimestamp(),
      });
    }

    const col = params.targetType === 'player' ? 'playerProfiles' : 'teamProfiles';
    await updateDoc(doc(db, col, params.targetId), {
      followersCount: increment(params.currentlyFollowing ? -1 : 1),
      updatedAt: serverTimestamp(),
    });

    if (!params.currentlyFollowing && params.targetOwnerUid && params.targetOwnerUid !== params.followerUid) {
      await createNotification({
        recipientUid: params.targetOwnerUid,
        actorUid: params.followerUid,
        actorName: params.followerName,
        actorAvatar: params.followerAvatar,
        type: 'follow',
        title: 'New Follower',
        body: `${params.followerName} started following ${params.targetType === 'team' ? 'your team' : 'you'}.`,
        targetType: params.targetType,
        targetId: params.targetId,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ==================== FRIENDS & FRIEND REQUESTS ====================

export function getFriendshipId(uid1: string, uid2: string): string {
  return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
}

export function subscribeFriendships(uid: string, cb: (list: Friendship[]) => void) {
  let listA: Friendship[] = [];
  let listB: Friendship[] = [];

  const emit = () => {
    const map = new Map<string, Friendship>();
    [...listA, ...listB].forEach((f) => map.set(f.friendshipId, f));
    const sorted = Array.from(map.values()).sort(
      (a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt)
    );
    cb(sorted);
  };

  const u1 = onSnapshot(
    query(collection(db, 'friendships'), where('userA', '==', uid), limit(200)),
    (snap) => {
      listA = snap.docs.map((d) => d.data() as Friendship);
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
  );

  const u2 = onSnapshot(
    query(collection(db, 'friendships'), where('userB', '==', uid), limit(200)),
    (snap) => {
      listB = snap.docs.map((d) => d.data() as Friendship);
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
  );

  return () => {
    u1();
    u2();
  };
}

export async function sendFriendRequest(params: {
  requesterUid: string;
  requesterName: string;
  requesterAvatar?: string;
  recipientUid: string;
  recipientName: string;
  recipientAvatar?: string;
  targetType: 'player' | 'team';
  targetId: string;
  existing?: Friendship;
}): Promise<void> {
  if (!params.recipientUid || params.requesterUid === params.recipientUid) return;

  const friendshipId = getFriendshipId(params.requesterUid, params.recipientUid);
  const path = `friendships/${friendshipId}`;
  const ref = doc(db, 'friendships', friendshipId);
  const isReqA = params.requesterUid < params.recipientUid;
  const userA = isReqA ? params.requesterUid : params.recipientUid;
  const userB = isReqA ? params.recipientUid : params.requesterUid;

  let current = params.existing;
  if (!current) {
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) current = snap.data() as Friendship;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  if (current && (current.status === 'pending' || current.status === 'accepted')) {
    return;
  }

  try {
    if (current && current.status === 'declined') {
      await updateDoc(ref, {
        requesterUid: params.requesterUid,
        recipientUid: params.recipientUid,
        requesterName: params.requesterName.slice(0, 80),
        requesterAvatar: (params.requesterAvatar || '').slice(0, 500),
        recipientName: params.recipientName.slice(0, 80),
        recipientAvatar: (params.recipientAvatar || '').slice(0, 500),
        targetType: params.targetType,
        targetId: params.targetId,
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        friendshipId,
        userA,
        userB,
        requesterUid: params.requesterUid,
        recipientUid: params.recipientUid,
        requesterName: params.requesterName.slice(0, 80),
        requesterAvatar: (params.requesterAvatar || '').slice(0, 500),
        recipientName: params.recipientName.slice(0, 80),
        recipientAvatar: (params.recipientAvatar || '').slice(0, 500),
        targetType: params.targetType,
        targetId: params.targetId,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Ensure requester also follows the target so if declined or pending they remain a follower
    const followId = `${params.requesterUid}_${params.targetType}_${params.targetId}`;
    const followRef = doc(db, 'followers', followId);
    const followSnap = await getDoc(followRef).catch(() => null);
    if (followSnap && !followSnap.exists()) {
      await setDoc(followRef, {
        followId,
        followerUid: params.requesterUid,
        targetType: params.targetType,
        targetId: params.targetId,
        createdAt: serverTimestamp(),
      });
      const col = params.targetType === 'player' ? 'playerProfiles' : 'teamProfiles';
      await updateDoc(doc(db, col, params.targetId), {
        followersCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    await createNotification({
      recipientUid: params.recipientUid,
      actorUid: params.requesterUid,
      actorName: params.requesterName,
      actorAvatar: params.requesterAvatar,
      type: 'friend_request',
      title: 'New Friend Request',
      body: `${params.requesterName} sent you a friend request. Accept to become friends, or ignore to keep as a follower.`,
      targetType: 'friendship',
      targetId: friendshipId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function respondToFriendRequest(params: {
  friendship: Friendship;
  decision: 'accepted' | 'declined';
  responderName: string;
  responderAvatar?: string;
}): Promise<void> {
  const path = `friendships/${params.friendship.friendshipId}`;
  try {
    await updateDoc(doc(db, 'friendships', params.friendship.friendshipId), {
      status: params.decision,
      updatedAt: serverTimestamp(),
    });

    if (params.decision === 'accepted') {
      await createNotification({
        recipientUid: params.friendship.requesterUid,
        actorUid: params.friendship.recipientUid,
        actorName: params.responderName,
        actorAvatar: params.responderAvatar,
        type: 'friend_accepted',
        title: 'Friend Request Accepted',
        body: `${params.responderName} accepted your friend request. You are now friends!`,
        targetType: 'friendship',
        targetId: params.friendship.friendshipId,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelOrUnfriend(friendship: Friendship): Promise<void> {
  const path = `friendships/${friendship.friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendship.friendshipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeSavedPosts(uid: string, cb: (ids: Set<string>) => void) {
  const q = query(collection(db, 'savedPosts'), where('userId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const s = new Set<string>();
      snap.docs.forEach((d) => {
        s.add((d.data() as { postId: string }).postId);
      });
      cb(s);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'savedPosts')
  );
}

export async function toggleSavePost(uid: string, postId: string, currentlySaved: boolean): Promise<void> {
  const saveId = `${uid}_${postId}`;
  try {
    if (currentlySaved) {
      await deleteDoc(doc(db, 'savedPosts', saveId));
    } else {
      await setDoc(doc(db, 'savedPosts', saveId), {
        saveId,
        userId: uid,
        postId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `savedPosts/${saveId}`);
  }
}

// ==================== HYPE CALLS ====================

const recentHypeTargets: Record<string, number> = {};

export function subscribeIncomingHypeCalls(uid: string, cb: (calls: HypeCall[]) => void) {
  const q = query(collection(db, 'hypeCalls'), where('targetOwnerUid', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as HypeCall);
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'hypeCalls')
  );
}

export async function sendHypeCall(params: {
  senderUser: UserAccount;
  senderName: string;
  senderAvatar?: string;
  targetType: 'player' | 'team';
  targetId: string;
  targetOwnerUid: string;
  targetName: string;
  message?: string;
}): Promise<void> {
  if (params.targetOwnerUid === params.senderUser.uid) {
    throw new Error('You cannot send a Hype Call to yourself.');
  }

  const today = getTodayKey();
  const currentCount =
    params.senderUser.lastHypeCallDate === today ? params.senderUser.dailyHypeCallCount : 0;

  if (currentCount >= 5) {
    throw new Error('Daily Hype Call limit reached (5/5). Your quota resets tomorrow.');
  }

  const spamKey = `${params.targetType}_${params.targetId}`;
  const lastAt = recentHypeTargets[spamKey] || 0;
  if (Date.now() - lastAt < 30000) {
    throw new Error('Cooldown active: please wait 30 seconds before sending another Hype Call to this target.');
  }

  const callId = makeId('hcall');
  const path = `hypeCalls/${callId}`;
  try {
    await setDoc(doc(db, 'hypeCalls', callId), {
      callId,
      senderUid: params.senderUser.uid,
      senderName: params.senderName.slice(0, 80),
      senderAvatar: (params.senderAvatar || '').slice(0, 500),
      targetType: params.targetType,
      targetId: params.targetId,
      targetOwnerUid: params.targetOwnerUid,
      targetName: params.targetName.slice(0, 80),
      message: (params.message || 'Ready to squad up — sending massive Hype!').slice(0, 200),
      dayKey: today,
      seen: false,
      createdAt: serverTimestamp(),
    });

    recentHypeTargets[spamKey] = Date.now();

    await updateDoc(doc(db, 'users', params.senderUser.uid), {
      dailyHypeCallCount: currentCount + 1,
      lastHypeCallDate: today,
      updatedAt: serverTimestamp(),
    });

    const col = params.targetType === 'player' ? 'playerProfiles' : 'teamProfiles';
    await updateDoc(doc(db, col, params.targetId), {
      hypeCallsReceived: increment(1),
      hypeScore: increment(5),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      recipientUid: params.targetOwnerUid,
      actorUid: params.senderUser.uid,
      actorName: params.senderName,
      actorAvatar: params.senderAvatar,
      type: 'hype_call',
      title: 'Incoming HYPE CALL!',
      body: `${params.senderName} sent a Hype Call to ${params.targetName}!`,
      targetType: params.targetType,
      targetId: params.targetId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markHypeCallSeen(callId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'hypeCalls', callId), { seen: true });
  } catch {
    // non-fatal
  }
}

// ==================== RECRUITMENT ====================

export function subscribeRecruitmentForUser(uid: string, cb: (items: RecruitmentItem[]) => void) {
  let asPlayer: RecruitmentItem[] = [];
  let asManager: RecruitmentItem[] = [];

  const emit = () => {
    const merged = new Map<string, RecruitmentItem>();
    [...asPlayer, ...asManager].forEach((i) => merged.set(i.itemId, i));
    const list = Array.from(merged.values());
    list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    cb(list);
  };

  const u1 = onSnapshot(
    query(collection(db, 'recruitmentItems'), where('playerUid', '==', uid), limit(60)),
    (snap) => {
      asPlayer = snap.docs.map((d) => d.data() as RecruitmentItem);
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'recruitmentItems')
  );

  const u2 = onSnapshot(
    query(collection(db, 'recruitmentItems'), where('managerUid', '==', uid), limit(60)),
    (snap) => {
      asManager = snap.docs.map((d) => d.data() as RecruitmentItem);
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'recruitmentItems')
  );

  return () => {
    u1();
    u2();
  };
}

export async function createRecruitmentItem(input: {
  kind: 'application' | 'invitation';
  team: TeamProfile;
  player: PlayerProfile;
  role: string;
  message?: string;
  actorUid: string;
}): Promise<void> {
  const itemId = makeId('rec');
  const path = `recruitmentItems/${itemId}`;
  try {
    await setDoc(doc(db, 'recruitmentItems', itemId), {
      itemId,
      kind: input.kind,
      teamId: input.team.teamId,
      teamName: input.team.teamName.slice(0, 80),
      teamLogo: (input.team.logoUrl || '').slice(0, 500),
      managerUid: input.team.managerUid,
      playerUid: input.player.uid,
      playerName: input.player.displayName.slice(0, 80),
      playerIgn: input.player.ign.slice(0, 40),
      playerAvatar: (input.player.avatarUrl || '').slice(0, 500),
      role: input.role.slice(0, 40),
      game: input.team.gameCategory.slice(0, 60),
      message: (input.message || '').slice(0, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const isApp = input.kind === 'application';
    await createNotification({
      recipientUid: isApp ? input.team.managerUid : input.player.uid,
      actorUid: input.actorUid,
      actorName: isApp ? input.player.ign : input.team.teamName,
      actorAvatar: isApp ? input.player.avatarUrl : input.team.logoUrl,
      type: isApp ? 'recruitment_apply' : 'team_invite',
      title: isApp ? 'New Team Application' : 'Team Roster Invitation',
      body: isApp
        ? `${input.player.ign} applied to join ${input.team.teamName} as ${input.role}.`
        : `${input.team.teamName} invited you to join as ${input.role}.`,
      targetType: 'recruitment',
      targetId: itemId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateRecruitmentStatus(
  item: RecruitmentItem,
  status: 'accepted' | 'rejected' | 'withdrawn',
  actorUid: string
): Promise<void> {
  const path = `recruitmentItems/${item.itemId}`;
  try {
    await updateDoc(doc(db, 'recruitmentItems', item.itemId), {
      status,
      updatedAt: serverTimestamp(),
    });

    if (status === 'accepted' && actorUid === item.managerUid) {
      await addTeamMember(item.teamId, item.managerUid, {
        userId: item.playerUid,
        displayName: item.playerName,
        ign: item.playerIgn,
        avatarUrl: item.playerAvatar,
        rosterRole: 'main',
        inGameRole: item.role,
      });
    }

    const recipientUid = actorUid === item.managerUid ? item.playerUid : item.managerUid;
    await createNotification({
      recipientUid,
      actorUid,
      actorName: actorUid === item.managerUid ? item.teamName : item.playerIgn,
      type: 'recruitment_update',
      title: `Recruitment ${status.charAt(0).toUpperCase() + status.slice(1)}`,
      body: `${item.teamName} · ${item.playerIgn} (${item.role}) is now ${status}.`,
      targetType: 'recruitment',
      targetId: item.itemId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ==================== REAL-TIME CHAT ====================

export function subscribeConversations(uid: string, cb: (convs: Conversation[]) => void) {
  let listA: Conversation[] = [];
  let listB: Conversation[] = [];

  const emit = () => {
    const map = new Map<string, Conversation>();
    [...listA, ...listB].forEach((c) => map.set(c.convId, c));
    const sorted = Array.from(map.values()).sort(
      (a, b) => toMillis(b.lastMessageAt) - toMillis(a.lastMessageAt)
    );
    cb(sorted);
  };

  const u1 = onSnapshot(
    query(collection(db, 'conversations'), where('participantA', '==', uid), limit(50)),
    (snap) => {
      listA = snap.docs.map((d) => d.data() as Conversation);
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );

  const u2 = onSnapshot(
    query(collection(db, 'conversations'), where('participantB', '==', uid), limit(50)),
    (snap) => {
      listB = snap.docs.map((d) => d.data() as Conversation);
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
  );

  return () => {
    u1();
    u2();
  };
}

export function subscribeMessages(convId: string, uid: string, cb: (msgs: ChatMessage[]) => void) {
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    where('participants', 'array-contains', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ChatMessage);
      items.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/messages`)
  );
}

function sanitizeParticipantMeta(meta?: ParticipantMeta): ParticipantMeta {
  const clean: ParticipantMeta = {};
  if (typeof meta?.name === 'string' && meta.name.trim()) {
    clean.name = meta.name.trim().slice(0, 80);
  }
  if (typeof meta?.avatar === 'string' && meta.avatar.trim()) {
    clean.avatar = meta.avatar.trim().slice(0, 500);
  }
  if (typeof meta?.role === 'string' && meta.role.trim()) {
    clean.role = meta.role.trim().slice(0, 40);
  }
  return clean;
}

export async function openOrCreateConversation(params: {
  myUid: string;
  myMeta: ParticipantMeta;
  otherUid: string;
  otherMeta: ParticipantMeta;
  existingConv?: Conversation;
}): Promise<string> {
  const convId = getConvId(params.myUid, params.otherUid);
  const path = `conversations/${convId}`;
  const ref = doc(db, 'conversations', convId);
  const cleanMyMeta = sanitizeParticipantMeta(params.myMeta);
  const cleanOtherMeta = sanitizeParticipantMeta(params.otherMeta);
  const isMeA = params.myUid < params.otherUid;

  let exists = Boolean(params.existingConv);
  if (!exists) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  if (!exists) {
    try {
      await setDoc(ref, {
        convId,
        participantA: isMeA ? params.myUid : params.otherUid,
        participantB: isMeA ? params.otherUid : params.myUid,
        participantAMeta: isMeA ? cleanMyMeta : cleanOtherMeta,
        participantBMeta: isMeA ? cleanOtherMeta : cleanMyMeta,
        lastMessageText: 'Conversation started',
        lastMessageType: 'text',
        lastMessageAt: serverTimestamp(),
        lastSenderUid: params.myUid,
        unreadForA: 0,
        unreadForB: 0,
        blockedBy: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        ...(isMeA
          ? { participantAMeta: cleanMyMeta, participantBMeta: cleanOtherMeta }
          : { participantBMeta: cleanMyMeta, participantAMeta: cleanOtherMeta }),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  return convId;
}

export async function sendChatMessage(params: {
  conv: Conversation;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  mediaType: 'text' | 'image' | 'video' | 'voice' | 'shared_post';
  text?: string;
  mediaUrl?: string;
  voiceDurationSec?: number;
  sharedPost?: SharedPostPayload;
}): Promise<void> {
  if (params.conv.blockedBy && params.conv.blockedBy.length > 0) {
    throw new Error('Messaging is disabled because one participant has blocked this conversation.');
  }

  const messageId = makeId('msg');
  const path = `conversations/${params.conv.convId}/messages/${messageId}`;
  const isSenderA = params.conv.participantA === params.senderUid;
  const recipientUid = isSenderA ? params.conv.participantB : params.conv.participantA;

  try {
    const payload: Record<string, unknown> = {
      messageId,
      convId: params.conv.convId,
      participants: [params.conv.participantA, params.conv.participantB],
      senderUid: params.senderUid,
      mediaType: params.mediaType,
      status: 'delivered',
      createdAt: serverTimestamp(),
    };
    if (params.text) payload.text = params.text.trim().slice(0, 2000);
    if (params.mediaUrl) payload.mediaUrl = params.mediaUrl.slice(0, 500);
    if (typeof params.voiceDurationSec === 'number') payload.voiceDurationSec = params.voiceDurationSec;
    if (params.sharedPost) {
      const sp: Record<string, unknown> = {
        postId: params.sharedPost.postId.slice(0, 128),
        postKind: params.sharedPost.postKind,
        authorName: (params.sharedPost.authorName || 'Player').slice(0, 80),
        game: (params.sharedPost.game || 'Esports').slice(0, 60),
        content: (params.sharedPost.content || '').slice(0, 300),
        mediaType: params.sharedPost.mediaType,
      };
      if (params.sharedPost.authorAvatar) {
        sp.authorAvatar = params.sharedPost.authorAvatar.slice(0, 500);
      }
      if (params.sharedPost.title) {
        sp.title = params.sharedPost.title.slice(0, 140);
      }
      if (params.sharedPost.mediaUrl) {
        sp.mediaUrl = params.sharedPost.mediaUrl.slice(0, 500);
      }
      payload.sharedPost = sp;
    }

    await setDoc(doc(db, 'conversations', params.conv.convId, 'messages', messageId), payload);

    const isSharedReel =
      params.sharedPost?.postKind === 'reel' ||
      params.sharedPost?.postKind === 'video' ||
      params.sharedPost?.mediaType === 'video';
    const preview =
      params.mediaType === 'text'
        ? (params.text || '').trim().slice(0, 120)
        : params.mediaType === 'image'
        ? 'Sent an image'
        : params.mediaType === 'video'
        ? 'Sent a video clip'
        : params.mediaType === 'shared_post'
        ? `${isSharedReel ? 'Shared a reel' : 'Shared a post'}: ${(
            params.sharedPost?.title ||
            params.sharedPost?.content ||
            params.sharedPost?.authorName ||
            ''
          ).trim()}`.slice(0, 120)
        : 'Sent a voice message';

    await updateDoc(doc(db, 'conversations', params.conv.convId), {
      lastMessageText: preview,
      lastMessageType: params.mediaType,
      lastMessageAt: serverTimestamp(),
      lastSenderUid: params.senderUid,
      unreadForA: isSenderA ? params.conv.unreadForA : (params.conv.unreadForA || 0) + 1,
      unreadForB: isSenderA ? (params.conv.unreadForB || 0) + 1 : params.conv.unreadForB,
      typingUid: '',
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      recipientUid,
      actorUid: params.senderUid,
      actorName: params.senderName,
      actorAvatar: params.senderAvatar,
      type: 'message',
      title: 'New Direct Message',
      body: `${params.senderName}: ${preview}`,
      targetType: 'conversation',
      targetId: params.conv.convId,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markConversationSeen(conv: Conversation, viewerUid: string, unseenMessages: ChatMessage[]): Promise<void> {
  const isViewerA = conv.participantA === viewerUid;
  try {
    if ((isViewerA && conv.unreadForA > 0) || (!isViewerA && conv.unreadForB > 0)) {
      await updateDoc(doc(db, 'conversations', conv.convId), {
        ...(isViewerA ? { unreadForA: 0 } : { unreadForB: 0 }),
        updatedAt: serverTimestamp(),
      });
    }
    const toMark = unseenMessages.filter((m) => m.senderUid !== viewerUid && m.status !== 'seen').slice(-15);
    await Promise.all(
      toMark.map((m) =>
        updateDoc(doc(db, 'conversations', conv.convId, 'messages', m.messageId), {
          status: 'seen',
          seenAt: serverTimestamp(),
        }).catch(() => {})
      )
    );
  } catch {
    // non-fatal
  }
}

export async function setTypingIndicator(convId: string, uid: string, isTyping: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId), {
      typingUid: isTyping ? uid : '',
      typingAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

export async function toggleBlockConversation(conv: Conversation, myUid: string): Promise<void> {
  const existing = conv.blockedBy || [];
  const next = existing.includes(myUid)
    ? existing.filter((u) => u !== myUid)
    : [...existing, myUid].slice(0, 2);
  try {
    await updateDoc(doc(db, 'conversations', conv.convId), {
      blockedBy: next,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conv.convId}`);
  }
}

// ==================== NOTIFICATIONS ====================

export function subscribeNotifications(uid: string, cb: (items: NotificationItem[]) => void) {
  const q = query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as NotificationItem);
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
}

export async function createNotification(input: {
  recipientUid: string;
  actorUid: string;
  actorName: string;
  actorAvatar?: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  targetType?: string;
  targetId?: string;
}): Promise<void> {
  const notifId = makeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      notifId,
      recipientUid: input.recipientUid,
      actorUid: input.actorUid,
      actorName: input.actorName.slice(0, 80),
      actorAvatar: (input.actorAvatar || '').slice(0, 500),
      type: input.type,
      title: input.title.slice(0, 120),
      body: input.body.slice(0, 300),
      targetType: (input.targetType || '').slice(0, 40),
      targetId: (input.targetId || '').slice(0, 260),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-fatal notification dispatch
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// ==================== REPORTS & ADMIN ====================

export async function submitReport(input: {
  reporterUid: string;
  targetType: ReportItem['targetType'];
  targetId: string;
  reason: string;
  details?: string;
}): Promise<void> {
  const reportId = makeId('rpt');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      reporterUid: input.reporterUid,
      targetType: input.targetType,
      targetId: input.targetId.slice(0, 200),
      reason: input.reason.slice(0, 120),
      details: (input.details || '').slice(0, 600),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
  }
}

export function subscribeGameCategories(cb: (games: GameCategory[]) => void, includeInactive = false) {
  const q = includeInactive
    ? query(collection(db, 'gameCategories'), limit(60))
    : query(collection(db, 'gameCategories'), where('active', '==', true), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as GameCategory);
      items.sort((a, b) => a.name.localeCompare(b.name));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'gameCategories')
  );
}

export function subscribeReports(cb: (reports: ReportItem[]) => void) {
  const q = query(collection(db, 'reports'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ReportItem);
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
  );
}

export async function adminToggleVerify(col: 'playerProfiles' | 'teamProfiles', id: string, nextVal: boolean) {
  try {
    await updateDoc(doc(db, col, id), { isVerified: nextVal, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${col}/${id}`);
  }
}

export async function adminToggleSuspend(col: 'playerProfiles' | 'teamProfiles', id: string, nextVal: boolean) {
  try {
    await updateDoc(doc(db, col, id), { isSuspended: nextVal, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${col}/${id}`);
  }
}

export async function adminRemovePost(postId: string, isRemoved: boolean) {
  try {
    await updateDoc(doc(db, 'posts', postId), { isRemoved, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function adminResolveReport(reportId: string, adminUid: string, status: 'resolved' | 'dismissed') {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      resolvedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminUpsertGameCategory(input: {
  gameId?: string;
  name: string;
  shortCode: string;
  genre: string;
  active: boolean;
}) {
  const gameId = input.gameId || makeId('game');
  try {
    await setDoc(doc(db, 'gameCategories', gameId), {
      gameId,
      name: input.name.trim().slice(0, 60),
      shortCode: input.shortCode.trim().toUpperCase().slice(0, 16),
      genre: input.genre.trim().slice(0, 40),
      active: input.active,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gameCategories/${gameId}`);
  }
}

export async function adminDeleteGameCategory(gameId: string) {
  try {
    await deleteDoc(doc(db, 'gameCategories', gameId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gameCategories/${gameId}`);
  }
}

export async function adminSeedProEcosystem(adminUid: string): Promise<void> {
  const games = [
    { gameId: 'game_valorant', name: 'Valorant', shortCode: 'VAL', genre: 'Tactical FPS' },
    { gameId: 'game_pubgm', name: 'PUBG Mobile', shortCode: 'PUBGM', genre: 'Battle Royale' },
    { gameId: 'game_freefire', name: 'Free Fire', shortCode: 'FF', genre: 'Battle Royale' },
    { gameId: 'game_cs2', name: 'Counter-Strike 2', shortCode: 'CS2', genre: 'Tactical FPS' },
    { gameId: 'game_mlbb', name: 'Mobile Legends', shortCode: 'MLBB', genre: 'MOBA' },
    { gameId: 'game_apex', name: 'Apex Legends', shortCode: 'APEX', genre: 'Battle Royale' },
  ];

  await Promise.all(
    games.map((g) =>
      setDoc(doc(db, 'gameCategories', g.gameId), {
        ...g,
        active: true,
        createdAt: serverTimestamp(),
      })
    )
  );

  const players: Omit<PlayerProfile, 'createdAt' | 'updatedAt' | 'lastSeenAt'>[] = [
    {
      uid: 'pro_kairo_ace',
      displayName: 'Kairo Vance',
      ign: 'KairoACE',
      username: 'kairo.ace',
      avatarUrl: ASSETS.avatarAce,
      coverUrl: ASSETS.arenaHero,
      primaryGame: 'Valorant',
      games: ['Valorant', 'Counter-Strike 2'],
      uidInGame: 'KAIRO#9910',
      currentTeamId: 'team_astraeus_pro',
      currentTeamName: 'Astraeus Esports',
      previousTeams: ['Vanguard Five', 'Obsidian Pulse'],
      preferredRole: 'IGL (In-Game Leader)',
      competitiveLevel: 'Tier-1',
      experienceYears: '4 Years',
      availability: 'Open to Offers',
      preferredTeamType: 'Franchise / Tier-1 Org',
      achievements: ['South Asia Challengers Finalist 2026', 'MVP Grand Finals Week 3'],
      tournamentHistory: ['VCL Challengers Split 2 - 1st', 'Apex Invitational - Top 4'],
      country: 'Singapore',
      region: 'SEA',
      bio: 'Tier-1 tactical IGL & primary entry caller. Seeking high-discipline international roster.',
      socialLinks: { discord: 'kairo#0001', twitch: 'twitch.tv/kairoace' },
      followersCount: 1840,
      postsCount: 24,
      hypeScore: 420,
      profileViews: 5320,
      hypeCallsReceived: 39,
      isVerified: true,
      isSuspended: false,
      onlineStatus: 'online',
    },
    {
      uid: 'pro_nova_lin',
      displayName: 'Nova Lin',
      ign: 'NovaX',
      username: 'novax.val',
      avatarUrl: ASSETS.avatarNova,
      coverUrl: ASSETS.teamCover,
      primaryGame: 'PUBG Mobile',
      games: ['PUBG Mobile', 'Free Fire'],
      uidInGame: '5198420911',
      currentTeamId: '',
      currentTeamName: '',
      previousTeams: ['Helios Prime'],
      preferredRole: 'Rusher / Entry',
      competitiveLevel: 'Pro',
      experienceYears: '3 Years',
      availability: 'Free Agent',
      preferredTeamType: 'Sponsored Pro Roster',
      achievements: ['PMGC Regional Qualifier Top Fragger', 'SEA Scrim League S8 Champion'],
      tournamentHistory: ['PMPL SEA Championship - 3rd', 'Skyline Cup - 1st'],
      country: 'Malaysia',
      region: 'SEA',
      bio: 'Aggressive entry fragger with 2.4 K/D in Tier-1 scrims. Available immediately for tryouts.',
      socialLinks: { discord: 'novax#7712', youtube: 'youtube.com/@novaxgg' },
      followersCount: 1420,
      postsCount: 19,
      hypeScore: 315,
      profileViews: 3890,
      hypeCallsReceived: 28,
      isVerified: true,
      isSuspended: false,
      onlineStatus: 'online',
    },
    {
      uid: 'pro_zephyr_sniper',
      displayName: 'Arjun Sen',
      ign: 'ZephyrAWP',
      username: 'zephyr.awp',
      avatarUrl: ASSETS.highlightThumb,
      coverUrl: ASSETS.arenaHero,
      primaryGame: 'Free Fire',
      games: ['Free Fire', 'BGMI'],
      uidInGame: '2049182736',
      currentTeamId: '',
      currentTeamName: '',
      previousTeams: ['Crimson Fang'],
      preferredRole: 'Sniper / AWPer',
      competitiveLevel: 'Semi-Pro',
      experienceYears: '2 Years',
      availability: 'Looking for Team',
      preferredTeamType: 'Tournament Roster',
      achievements: ['FFWS Open Qualifier #2 MVP', 'National Campus Clash Winner'],
      tournamentHistory: ['South Asia Pro Scrims - 2nd'],
      country: 'Bangladesh',
      region: 'South Asia',
      bio: 'Double-sniper specialist & clutch anchor. Looking for disciplined South Asia squad.',
      socialLinks: { discord: 'zephyr#4420' },
      followersCount: 680,
      postsCount: 11,
      hypeScore: 190,
      profileViews: 1740,
      hypeCallsReceived: 14,
      isVerified: false,
      isSuspended: false,
      onlineStatus: 'offline',
    },
  ];

  await Promise.all(
    players.map((p) =>
      setDoc(doc(db, 'playerProfiles', p.uid), {
        ...p,
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  const teams: Omit<TeamProfile, 'createdAt' | 'updatedAt'>[] = [
    {
      teamId: 'team_astraeus_pro',
      managerUid: adminUid,
      managerName: 'Marcus Reid',
      teamName: 'Astraeus Esports',
      teamUsername: 'astraeus.gg',
      orgName: 'Astraeus Gaming Group',
      logoUrl: ASSETS.teamLogoValkyrie,
      coverUrl: ASSETS.teamCover,
      gameCategory: 'Valorant',
      description: 'International competitive organization fielding Tier-1 tactical FPS and mobile rosters with full bootcamp support.',
      region: 'SEA',
      establishedDate: '2023',
      socialLinks: { discord: 'discord.gg/astraeus', x: 'x.com/astraeusgg' },
      achievements: ['Challengers Split 2 Champions', 'Masters Qualifier Semifinalists'],
      tournamentResults: ['1st — Pacific Scrim Series', '2nd — Asian Masters Invitational'],
      isRecruiting: true,
      requiredRoles: ['Controller / Flex', 'Sniper / AWPer'],
      competitiveLevel: 'Tier-1',
      followersCount: 3450,
      hypeScore: 680,
      hypeCallsReceived: 62,
      isVerified: true,
      isSuspended: false,
    },
    {
      teamId: 'team_crimson_vanguard',
      managerUid: adminUid,
      managerName: 'Elena Costa',
      teamName: 'Crimson Vanguard',
      teamUsername: 'crimson.vg',
      orgName: 'Vanguard Interactive',
      logoUrl: ASSETS.arenaHero,
      coverUrl: ASSETS.highlightThumb,
      gameCategory: 'PUBG Mobile',
      description: 'Bootcamped South Asia & MENA mobile division actively scouting fearless rushers and disciplined IGLs.',
      region: 'South Asia',
      establishedDate: '2024',
      socialLinks: { youtube: 'youtube.com/@crimsonvg' },
      achievements: ['South Asia Pro Scrim Cup Winners'],
      tournamentResults: ['1st — Dhaka Arena Finals', 'Top 6 — Regional Championship'],
      isRecruiting: true,
      requiredRoles: ['Rusher / Entry', 'Support'],
      competitiveLevel: 'Pro',
      followersCount: 1920,
      hypeScore: 410,
      hypeCallsReceived: 31,
      isVerified: true,
      isSuspended: false,
    },
  ];

  await Promise.all(
    teams.map(async (t) => {
      await setDoc(doc(db, 'teamProfiles', t.teamId), {
        ...t,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const mbrId = `mbr_seed_${t.teamId}`;
      await setDoc(doc(db, 'teamProfiles', t.teamId, 'members', mbrId), {
        memberId: mbrId,
        teamId: t.teamId,
        userId: 'pro_kairo_ace',
        displayName: 'Kairo Vance',
        ign: 'KairoACE',
        avatarUrl: ASSETS.avatarAce,
        rosterRole: 'main',
        inGameRole: 'IGL (In-Game Leader)',
        addedByUid: adminUid,
        joinedAt: serverTimestamp(),
      });
    })
  );

  const seedPosts: Omit<Post, 'createdAt' | 'updatedAt'>[] = [
    {
      postId: 'post_seed_finals',
      authorUid: 'pro_kairo_ace',
      authorType: 'player',
      authorName: 'KairoACE',
      authorHandle: 'kairo.ace',
      authorAvatar: ASSETS.avatarAce,
      authorVerified: true,
      postKind: 'match_result',
      game: 'Valorant',
      title: '2-0 Clean Sweep in Challengers Semifinals',
      content: 'Locked down Ascent 13-6 and Bind 13-9 with zero overtime drama. Huge shoutout to our support line for flawless utility timing tonight.',
      mediaUrl: ASSETS.highlightThumb,
      mediaType: 'image',
      likesCount: 48,
      commentsCount: 2,
      sharesCount: 9,
      hypeBreakdown: { hype: 22, love: 6, insane: 11, legend: 5, savage: 2, boost: 2 },
      isRemoved: false,
    },
    {
      postId: 'post_seed_recruit',
      authorUid: adminUid,
      authorType: 'team',
      authorName: 'Astraeus Esports',
      authorHandle: 'astraeus.gg',
      authorAvatar: ASSETS.teamLogoValkyrie,
      authorVerified: true,
      teamId: 'team_astraeus_pro',
      postKind: 'recruitment',
      game: 'Valorant',
      title: 'OPEN TRYOUTS: Tier-1 Controller & Sentinel',
      content: 'Astraeus Esports is holding private bootcamp trials for Split 3. Must have Tier-1/Pro scrim experience, fluent comms, and LAN availability. Apply directly from our Team Profile.',
      mediaUrl: ASSETS.teamCover,
      mediaType: 'image',
      recruitmentRole: 'Controller / Flex',
      recruitmentRegion: 'SEA',
      likesCount: 37,
      commentsCount: 1,
      sharesCount: 14,
      hypeBreakdown: { hype: 15, love: 4, insane: 4, legend: 3, savage: 1, boost: 10 },
      isRemoved: false,
    },
    {
      postId: 'post_seed_reel',
      authorUid: 'pro_nova_lin',
      authorType: 'player',
      authorName: 'NovaX',
      authorHandle: 'novax.val',
      authorAvatar: ASSETS.avatarNova,
      authorVerified: true,
      postKind: 'reel',
      game: 'PUBG Mobile',
      title: '1v4 Squad Wipe — Final Zone Erangel',
      content: 'Full recoil control on moving vehicle + instant nade swap in the final circle. Currently Free Agent for PMPL-level rosters!',
      mediaUrl: ASSETS.arenaHero,
      mediaType: 'image',
      likesCount: 64,
      commentsCount: 0,
      sharesCount: 19,
      hypeBreakdown: { hype: 26, love: 8, insane: 18, legend: 6, savage: 4, boost: 2 },
      isRemoved: false,
    },
  ];

  await Promise.all(
    seedPosts.map((p) =>
      setDoc(doc(db, 'posts', p.postId), {
        ...p,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );
}

// Unused import guard for getDocs if needed later
export { getDocs };
