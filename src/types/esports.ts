export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type AccountType = 'player' | 'manager';
export type CompetitiveLevel = 'Amateur' | 'Semi-Pro' | 'Pro' | 'Tier-1';
export type PlayerAvailability = 'Free Agent' | 'Looking for Team' | 'In Roster' | 'Open to Offers';
export type PostKind = 'text' | 'image' | 'video' | 'reel' | 'highlight' | 'recruitment' | 'match_result' | 'achievement';
export type RosterRole = 'owner' | 'manager' | 'main' | 'substitute';
export type HypeReactionKey = 'hype' | 'love' | 'insane' | 'legend' | 'savage' | 'boost';

export interface HypeBreakdown {
  hype: number;
  love: number;
  insane: number;
  legend: number;
  savage: number;
  boost: number;
}

export interface SocialLinks {
  discord?: string;
  twitch?: string;
  youtube?: string;
  x?: string;
  instagram?: string;
}

export interface UserAccount {
  uid: string;
  email: string;
  accountType: AccountType;
  status: 'active' | 'suspended';
  displayName?: string;
  photoUrl?: string;
  dailyHypeCallCount: number;
  lastHypeCallDate: string;
  blockedUserIds?: string[];
  notifyFollowers?: boolean;
  notifyHype?: boolean;
  notifyMessages?: boolean;
  notifyRecruitment?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerProfile {
  uid: string;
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
  followersCount: number;
  postsCount: number;
  hypeScore: number;
  profileViews: number;
  hypeCallsReceived: number;
  isVerified: boolean;
  isSuspended: boolean;
  onlineStatus: 'online' | 'offline';
  lastSeenAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamProfile {
  teamId: string;
  managerUid: string;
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
  followersCount: number;
  hypeScore: number;
  hypeCallsReceived: number;
  isVerified: boolean;
  isSuspended: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMember {
  memberId: string;
  teamId: string;
  userId?: string;
  displayName: string;
  ign: string;
  avatarUrl?: string;
  rosterRole: RosterRole;
  inGameRole?: string;
  addedByUid: string;
  joinedAt?: unknown;
}

export interface Post {
  postId: string;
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
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  hypeBreakdown: HypeBreakdown;
  isRemoved: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PostComment {
  commentId: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  text: string;
  parentCommentId?: string;
  replyToName?: string;
  createdAt?: unknown;
}

export interface Reaction {
  reactionId: string;
  targetType: 'post' | 'reel' | 'player' | 'team';
  targetId: string;
  userId: string;
  reactionType: HypeReactionKey;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HypeCall {
  callId: string;
  senderUid: string;
  senderName: string;
  senderAvatar?: string;
  targetType: 'player' | 'team';
  targetId: string;
  targetOwnerUid: string;
  targetName: string;
  message?: string;
  dayKey: string;
  seen: boolean;
  createdAt?: unknown;
}

export interface RecruitmentItem {
  itemId: string;
  kind: 'application' | 'invitation';
  teamId: string;
  teamName: string;
  teamLogo?: string;
  managerUid: string;
  playerUid: string;
  playerName: string;
  playerIgn: string;
  playerAvatar?: string;
  role: string;
  game: string;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Friendship {
  friendshipId: string;
  userA: string;
  userB: string;
  requesterUid: string;
  recipientUid: string;
  requesterName: string;
  requesterAvatar?: string;
  recipientName: string;
  recipientAvatar?: string;
  targetType: 'player' | 'team';
  targetId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParticipantMeta {
  name?: string;
  avatar?: string;
  role?: string;
}

export interface SharedPostPayload {
  postId: string;
  postKind: PostKind;
  authorName: string;
  authorAvatar?: string;
  game: string;
  title?: string;
  content: string;
  mediaUrl?: string;
  mediaType: 'none' | 'image' | 'video';
}

export interface Conversation {
  convId: string;
  participantA: string;
  participantB: string;
  participantAMeta?: ParticipantMeta;
  participantBMeta?: ParticipantMeta;
  lastMessageText?: string;
  lastMessageType?: 'text' | 'image' | 'video' | 'voice' | 'shared_post';
  lastMessageAt?: unknown;
  lastSenderUid?: string;
  unreadForA: number;
  unreadForB: number;
  typingUid?: string;
  typingAt?: unknown;
  blockedBy?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  messageId: string;
  convId: string;
  participants: string[];
  senderUid: string;
  text?: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video' | 'voice' | 'shared_post';
  voiceDurationSec?: number;
  sharedPost?: SharedPostPayload;
  status: 'sent' | 'delivered' | 'seen';
  seenAt?: unknown;
  createdAt?: unknown;
}

export interface NotificationItem {
  notifId: string;
  recipientUid: string;
  actorUid: string;
  actorName: string;
  actorAvatar?: string;
  type:
    | 'follow'
    | 'reaction'
    | 'hype_call'
    | 'comment'
    | 'reply'
    | 'message'
    | 'team_invite'
    | 'recruitment_apply'
    | 'recruitment_update'
    | 'friend_request'
    | 'friend_accepted';
  title: string;
  body: string;
  targetType?: string;
  targetId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface ReportItem {
  reportId: string;
  reporterUid: string;
  targetType: 'post' | 'user' | 'player' | 'team' | 'message';
  targetId: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolvedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GameCategory {
  gameId: string;
  name: string;
  shortCode: string;
  genre: string;
  active: boolean;
  createdAt?: unknown;
}

export const HYPE_REACTIONS: {
  key: HypeReactionKey;
  emoji: string;
  label: string;
  accent: string;
}[] = [
  { key: 'hype', emoji: '🔥', label: 'Hype', accent: 'text-amber-400' },
];

export const EMPTY_HYPE_BREAKDOWN = (): HypeBreakdown => ({
  hype: 0,
  love: 0,
  insane: 0,
  legend: 0,
  savage: 0,
  boost: 0,
});

export const DEFAULT_GAMES = [
  'Valorant',
  'PUBG Mobile',
  'Free Fire',
  'Counter-Strike 2',
  'Mobile Legends',
  'Apex Legends',
  'League of Legends',
  'Call of Duty Mobile',
  'Dota 2',
  'BGMI',
];

export const PLAYER_ROLES = [
  'IGL (In-Game Leader)',
  'Rusher / Entry',
  'Sniper / AWPer',
  'Support',
  'Controller / Flex',
  'Assaulter',
  'Scout / Lurker',
  'Carry / Duelist',
];

export const ESPORTS_REGIONS = [
  'South Asia',
  'SEA',
  'MENA',
  'Europe',
  'North America',
  'LATAM',
  'East Asia',
  'Oceania',
];

export const COMPETITIVE_LEVELS: CompetitiveLevel[] = ['Amateur', 'Semi-Pro', 'Pro', 'Tier-1'];
export const PLAYER_AVAILABILITIES: PlayerAvailability[] = [
  'Free Agent',
  'Looking for Team',
  'In Roster',
  'Open to Offers',
];

export const ASSETS = {
  arenaHero: '/src/assets/images/esports_arena_hero_1796224398654.jpg',
  teamCover: '/src/assets/images/team_cover_vortex_1796224399414.jpg',
  avatarAce: '/src/assets/images/player_avatar_ace_1796224399640.jpg',
  avatarNova: '/src/assets/images/player_avatar_nova_1796224399250.jpg',
  teamLogoValkyrie: '/src/assets/images/team_logo_valkyrie_1796224400237.jpg',
  highlightThumb: '/src/assets/images/highlight_clip_thumb_1796224402102.jpg',
};
