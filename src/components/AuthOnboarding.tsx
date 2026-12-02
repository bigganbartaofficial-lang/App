import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Gamepad2,
  KeyRound,
  Mail,
  Shield,
  Upload,
  Users,
} from 'lucide-react';
import {
  AccountType,
  ASSETS,
  COMPETITIVE_LEVELS,
  CompetitiveLevel,
  DEFAULT_GAMES,
  ESPORTS_REGIONS,
  PLAYER_AVAILABILITIES,
  PLAYER_ROLES,
  PlayerAvailability,
} from '../types/esports';
import {
  loginWithEmail,
  loginWithGoogle,
  logoutUser,
  registerWithEmail,
  resendVerificationEmail,
  resetPassword,
} from '../lib/firebase';
import {
  createUserAccount,
  makeId,
  savePlayerProfile,
  saveTeamProfile,
} from '../lib/esportsService';
import { uploadMediaFile } from '../lib/upload';

interface AuthOnboardingProps {
  firebaseUser: User | null;
  needsProfileSetup: boolean;
  existingAccountType?: AccountType;
  gameOptions: string[];
  onCompleted: () => void;
}

export const AuthOnboarding: React.FC<AuthOnboardingProps> = ({
  firebaseUser,
  needsProfileSetup,
  existingAccountType,
  gameOptions,
  onCompleted,
}) => {
  const games = gameOptions.length > 0 ? gameOptions : DEFAULT_GAMES;

  const [selectedRole, setSelectedRole] = useState<AccountType | null>(existingAccountType || null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authError, setAuthError] = useState('');

  // Profile completion fields (Player)
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [ign, setIgn] = useState('');
  const [username, setUsername] = useState('');
  const [primaryGame, setPrimaryGame] = useState(games[0] || 'Valorant');
  const [uidInGame, setUidInGame] = useState('');
  const [preferredRole, setPreferredRole] = useState(PLAYER_ROLES[0]);
  const [competitiveLevel, setCompetitiveLevel] = useState<CompetitiveLevel>('Semi-Pro');
  const [availability, setAvailability] = useState<PlayerAvailability>('Looking for Team');
  const [experienceYears, setExperienceYears] = useState('2 Years');
  const [country, setCountry] = useState('Bangladesh');
  const [region, setRegion] = useState(ESPORTS_REGIONS[0]);
  const [bio, setBio] = useState('');

  // Profile completion fields (Team Manager)
  const [teamName, setTeamName] = useState('');
  const [teamUsername, setTeamUsername] = useState('');
  const [orgName, setOrgName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [isRecruiting, setIsRecruiting] = useState(true);
  const [requiredRole, setRequiredRole] = useState(PLAYER_ROLES[1]);

  // Shared media uploads
  const [avatarUrl, setAvatarUrl] = useState(firebaseUser?.photoURL || '');
  const [coverUrl, setCoverUrl] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthMessage('');
    setAuthBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setAuthBusy(true);
    try {
      if (authMode === 'forgot') {
        await resetPassword(email.trim());
        setAuthMessage('Password reset email sent. Check your inbox.');
        setAuthMode('signin');
      } else if (authMode === 'signup') {
        await registerWithEmail(email.trim(), password);
        setAuthMessage('Account created. Verify your email address via the link sent to your inbox, then click Refresh Verification.');
      } else {
        await loginWithEmail(email.trim(), password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication error.';
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Please use Google Sign-In above or enable Email/Password in Firebase Console.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpload = async (file: File | undefined, kind: 'avatar' | 'cover') => {
    if (!file) return;
    setUploadingMedia(true);
    setAuthError('');
    try {
      const res = await uploadMediaFile(file, file.name);
      if (kind === 'avatar') setAvatarUrl(res.url);
      else setCoverUrl(res.url);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const role = selectedRole || existingAccountType || 'player';
    setSavingProfile(true);
    setAuthError('');
    try {
      await createUserAccount({
        uid: firebaseUser.uid,
        email: firebaseUser.email || 'user@strikr.gg',
        accountType: role,
        displayName: displayName || firebaseUser.displayName || ign || teamName || 'Member',
        photoUrl: avatarUrl || firebaseUser.photoURL || undefined,
      });

      if (role === 'player') {
        await savePlayerProfile(
          firebaseUser.uid,
          {
            displayName: displayName || firebaseUser.displayName || ign || 'Pro Player',
            ign: ign || displayName || 'Striker',
            username: username || ign || `player_${firebaseUser.uid.slice(0, 6)}`,
            avatarUrl: avatarUrl || firebaseUser.photoURL || ASSETS.avatarAce,
            coverUrl: coverUrl || ASSETS.arenaHero,
            primaryGame,
            games: [primaryGame],
            uidInGame,
            preferredRole,
            competitiveLevel,
            experienceYears,
            availability,
            country,
            region,
            bio,
          },
          true
        );
      } else {
        const teamId = makeId('team');
        await saveTeamProfile(
          teamId,
          firebaseUser.uid,
          {
            managerName: displayName || firebaseUser.displayName || 'Team Manager',
            teamName: teamName || 'Vanguard Squad',
            teamUsername: teamUsername || teamName || `team_${firebaseUser.uid.slice(0, 6)}`,
            orgName: orgName || teamName || 'Vanguard Org',
            logoUrl: avatarUrl || ASSETS.teamLogoValkyrie,
            coverUrl: coverUrl || ASSETS.teamCover,
            gameCategory: primaryGame,
            description: teamDesc || 'Competitive esports organization recruiting high-impact talent.',
            region,
            establishedDate: '2026',
            isRecruiting,
            requiredRoles: isRecruiting ? [requiredRole] : [],
            competitiveLevel,
          },
          true
        );
      }
      onCompleted();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Case: Signed in via Email/Password but email_verified is false
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#06080F] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-[#111625] border border-white/10 p-6 space-y-5">
          <div className="w-12 h-12 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
            <Mail className="w-6 h-6 text-violet-400" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-white">Verify Your Email Address</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              We sent a verification link to <span className="text-white font-medium">{firebaseUser.email}</span>. Click the link to activate secure database writes.
            </p>
          </div>
          {authMessage && <p className="text-xs text-emerald-400">{authMessage}</p>}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await firebaseUser.reload();
                window.location.reload();
              }}
              className="min-h-[44px] w-full rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors"
            >
              I Verified — Continue
            </button>
            <button
              type="button"
              onClick={async () => {
                await resendVerificationEmail();
                setAuthMessage('Verification email resent.');
              }}
              className="min-h-[44px] w-full rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium border border-white/10"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => logoutUser()}
              className="min-h-[44px] w-full rounded-xl text-xs text-slate-400 hover:text-white"
            >
              Sign Out & Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case: Signed in & needs profile setup
  if (firebaseUser && needsProfileSetup) {
    const activeRole = selectedRole || existingAccountType;

    if (!activeRole) {
      return (
        <div className="min-h-screen bg-[#06080F] flex items-center justify-center p-4 lg:p-8">
          <div className="max-w-4xl w-full space-y-8">
            <div className="text-center space-y-2">
              <p className="text-xs font-semibold tracking-wider text-violet-400 uppercase">Step 1 of 2 · Account Setup</p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Who Are You?</h1>
              <p className="text-sm text-slate-400 max-w-lg mx-auto">
                Choose your competitive role on STRIKR to unlock player scouting or roster recruitment tools.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <button
                type="button"
                onClick={() => setSelectedRole('player')}
                className="text-left rounded-2xl bg-[#111625] border border-white/10 hover:border-violet-500/60 p-6 space-y-4 transition-all group"
              >
                <div className="w-12 h-12 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                  <Gamepad2 className="w-6 h-6 text-violet-400" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">Player</h2>
                  <p className="text-xs text-slate-400 mt-1">Showcase stats, publish clips, and get scouted by verified teams.</p>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400" /> Competitive Player Profile & IGN</li>
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400" /> Apply to Recruiting Teams</li>
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400" /> Reels, Hype Reactions & Direct Chat</li>
                </ul>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRole('manager')}
                className="text-left rounded-2xl bg-[#111625] border border-white/10 hover:border-sky-500/60 p-6 space-y-4 transition-all group"
              >
                <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
                  <Shield className="w-6 h-6 text-sky-400" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">Team Manager</h2>
                  <p className="text-xs text-slate-400 mt-1">Build your esports organization, manage rosters, and recruit talent.</p>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400" /> Official Team Profile & Roster Manager</li>
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400" /> Publish Tryouts & Invite Players</li>
                  <li className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400" /> Filter Free Agents & Direct Scouting</li>
                </ul>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#06080F] py-8 px-4 flex items-center justify-center">
        <div className="max-w-2xl w-full rounded-2xl bg-[#111625] border border-white/10 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-violet-400">
                {activeRole === 'player' ? 'Player Profile Setup' : 'Team Manager & Organization Setup'}
              </p>
              <h1 className="font-display text-2xl font-bold text-white mt-0.5">
                Complete Your {activeRole === 'player' ? 'Player' : 'Team'} Identity
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRole(null)}
              className="min-h-[40px] px-3 rounded-xl border border-white/10 text-xs text-slate-300 hover:bg-white/5 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Switch Role
            </button>
          </div>

          <form onSubmit={handleCompleteProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  {activeRole === 'player' ? 'Full Name *' : 'Manager Name *'}
                </span>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
                />
              </label>

              {activeRole === 'player' ? (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">In-Game Name (IGN) *</span>
                  <input
                    required
                    value={ign}
                    onChange={(e) => setIgn(e.target.value)}
                    placeholder="KairoACE"
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </label>
              ) : (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Team Name *</span>
                  <input
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="Astraeus Esports"
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </label>
              )}
            </div>

            {activeRole === 'player' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Unique Username *</span>
                    <input
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="kairo.ace"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">In-Game UID / Player ID</span>
                    <input
                      value={uidInGame}
                      onChange={(e) => setUidInGame(e.target.value)}
                      placeholder="5198420911"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm font-mono text-white focus:outline-none focus:border-violet-500"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Primary Game</span>
                    <select
                      value={primaryGame}
                      onChange={(e) => setPrimaryGame(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {games.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Preferred Role</span>
                    <select
                      value={preferredRole}
                      onChange={(e) => setPreferredRole(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {PLAYER_ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Competitive Level</span>
                    <select
                      value={competitiveLevel}
                      onChange={(e) => setCompetitiveLevel(e.target.value as CompetitiveLevel)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {COMPETITIVE_LEVELS.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Availability</span>
                    <select
                      value={availability}
                      onChange={(e) => setAvailability(e.target.value as PlayerAvailability)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {PLAYER_AVAILABILITIES.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Region</span>
                    <select
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {ESPORTS_REGIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Country *</span>
                    <input
                      required
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Competitive Experience</span>
                    <input
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      placeholder="3 Years · Scrims & LAN"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Bio</span>
                    <input
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Aggressive IGL & entry fragger..."
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white"
                    />
                  </label>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Team Handle *</span>
                    <input
                      required
                      value={teamUsername}
                      onChange={(e) => setTeamUsername(e.target.value)}
                      placeholder="astraeus.gg"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Organization Name *</span>
                    <input
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Astraeus Gaming Group"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Game Category</span>
                    <select
                      value={primaryGame}
                      onChange={(e) => setPrimaryGame(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {games.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Region</span>
                    <select
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {ESPORTS_REGIONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Competitive Level</span>
                    <select
                      value={competitiveLevel}
                      onChange={(e) => setCompetitiveLevel(e.target.value as CompetitiveLevel)}
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                    >
                      {COMPETITIVE_LEVELS.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <label className="flex items-center gap-3 min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isRecruiting}
                      onChange={(e) => setIsRecruiting(e.target.checked)}
                      className="accent-sky-500 w-4 h-4"
                    />
                    <span className="text-sm text-slate-200">Actively Recruiting Players</span>
                  </label>
                  {isRecruiting && (
                    <label className="block space-y-1">
                      <select
                        value={requiredRole}
                        onChange={(e) => setRequiredRole(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                      >
                        {PLAYER_ROLES.map((r) => (
                          <option key={r} value={r}>Seeking: {r}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Team Description</span>
                  <textarea
                    rows={2}
                    value={teamDesc}
                    onChange={(e) => setTeamDesc(e.target.value)}
                    placeholder="Bootcamp support, scrim schedule, and tournament goals..."
                    className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 p-3 text-sm text-white"
                  />
                </label>
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="min-h-[44px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 hover:border-violet-500/50 px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                <span className="text-xs text-slate-300 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-violet-400" />
                  {activeRole === 'player' ? 'Upload Avatar' : 'Upload Team Logo'}
                </span>
                <span className="text-xs text-slate-500">{avatarUrl ? 'Ready' : 'Optional'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files?.[0], 'avatar')}
                />
              </label>

              <label className="min-h-[44px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 hover:border-sky-500/50 px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
                <span className="text-xs text-slate-300 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-400" />
                  Upload Cover Banner
                </span>
                <span className="text-xs text-slate-500">{coverUrl ? 'Ready' : 'Optional'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files?.[0], 'cover')}
                />
              </label>
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile || uploadingMedia}
              className="w-full min-h-[48px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {uploadingMedia
                ? 'Uploading Media...'
                : savingProfile
                ? 'Creating Profile...'
                : 'Launch Into STRIKR'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Case: Unauthenticated Onboarding ("Who Are You?" + Auth)
  return (
    <div className="min-h-screen bg-[#06080F] text-slate-100 flex flex-col">
      <div className="relative overflow-hidden border-b border-white/10">
        <img
          src={ASSETS.arenaHero}
          alt="Championship Esports Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06080F]/60 via-[#06080F]/80 to-[#06080F]" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="flex items-center gap-3 text-xs font-medium text-sky-400">
              <span>STRIKR</span>
              <span aria-hidden="true">·</span>
              <span>Esports Social & Recruitment Network</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance]">
              Where Competitive Talent Meets Pro Organizations
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
              Build your verified esports identity, publish highlight reels, scout free agents, send Hype Calls, and negotiate contracts in real time.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 sm:gap-6 text-left shrink-0">
            <div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">6</p>
              <p className="text-xs text-slate-400">Hype Reactions</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold text-violet-400 tabular-nums">1:1</p>
              <p className="text-xs text-slate-400">Live Scout Chat</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-bold text-sky-400 tabular-nums">24/7</p>
              <p className="text-xs text-slate-400">Roster Tryouts</p>
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {!selectedRole ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Who Are You?</h2>
                <p className="text-sm text-slate-400 mt-1">Select your account type to begin registration and profile setup.</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRole('player')}
                className="text-xs font-medium text-violet-400 hover:text-violet-300 self-start sm:self-auto"
              >
                Already registered? Sign in directly →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <button
                type="button"
                onClick={() => setSelectedRole('player')}
                className="group text-left rounded-2xl bg-[#111625] border border-white/10 hover:border-violet-500/60 p-6 sm:p-8 space-y-5 transition-all"
              >
                <div className="flex items-center justify-between">
                  <div className="w-14 h-14 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                    <Gamepad2 className="w-7 h-7 text-violet-400" />
                  </div>
                  <span className="text-xs font-semibold text-violet-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Select Player <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">PLAYER</h3>
                  <p className="text-sm text-slate-400 mt-1">
                    For solo competitors, free agents, and rostered pro athletes.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-300 pt-2 border-t border-white/10">
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400 shrink-0" /> Player Profile & Stats</span>
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400 shrink-0" /> Gaming Role & UID</span>
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400 shrink-0" /> Social Feed & Reels</span>
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-violet-400 shrink-0" /> Find & Apply to Teams</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRole('manager')}
                className="group text-left rounded-2xl bg-[#111625] border border-white/10 hover:border-sky-500/60 p-6 sm:p-8 space-y-5 transition-all"
              >
                <div className="flex items-center justify-between">
                  <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
                    <Users className="w-7 h-7 text-sky-400" />
                  </div>
                  <span className="text-xs font-semibold text-sky-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                    Select Manager <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">TEAM MANAGER</h3>
                  <p className="text-sm text-slate-400 mt-1">
                    For team captains, coaches, scouts, and esports organizations.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-300 pt-2 border-t border-white/10">
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400 shrink-0" /> Team Profile & Crest</span>
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400 shrink-0" /> Roster Management</span>
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400 shrink-0" /> Scout & Filter Players</span>
                  <span className="flex items-center gap-2"><Check className="w-3.5 h-3.5 text-sky-400 shrink-0" /> Direct Team Invitations</span>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-md mx-auto rounded-2xl bg-[#111625] border border-white/10 p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-violet-400">
                  {selectedRole === 'player' ? 'Player Account' : 'Team Manager Account'}
                </p>
                <h2 className="font-display text-2xl font-bold text-white">
                  {authMode === 'signin'
                    ? 'Sign In to STRIKR'
                    : authMode === 'signup'
                    ? 'Create Account'
                    : 'Reset Password'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRole(null)}
                className="min-h-[40px] px-3 rounded-xl border border-white/10 text-xs text-slate-300 hover:bg-white/5 flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="w-full min-h-[46px] rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
              </svg>
              Continue with Google
            </button>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-white/10" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            <form onSubmit={handleEmailAuth} className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-xs text-slate-300">Email Address</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@team.gg"
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
                />
              </label>

              {authMode !== 'forgot' && (
                <label className="block space-y-1">
                  <span className="text-xs text-slate-300">Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
                  />
                </label>
              )}

              {authError && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300 leading-relaxed">
                  {authError}
                </div>
              )}

              {authMessage && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-300">
                  {authMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'signin'
                  ? 'Sign In'
                  : authMode === 'signup'
                  ? 'Register Account'
                  : 'Send Reset Link'}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              {authMode === 'signin' ? (
                <>
                  <button type="button" onClick={() => setAuthMode('signup')} className="hover:text-white">
                    Create email account
                  </button>
                  <button type="button" onClick={() => setAuthMode('forgot')} className="hover:text-white">
                    Forgot password?
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setAuthMode('signin')} className="hover:text-white">
                  Back to Sign In
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
