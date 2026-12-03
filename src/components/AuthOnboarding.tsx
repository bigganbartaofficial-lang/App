import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  Crosshair,
  Gamepad2,
  KeyRound,
  Mail,
  MapPin,
  Shield,
  Upload,
} from 'lucide-react';
import {
  AccountType,
  ASSETS,
  DEFAULT_GAMES,
  PLAYER_ROLES,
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
import { detectBrowserLocation, inferRegionFromCountry } from '../lib/nearby';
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

  const [selectedRole, setSelectedRole] = useState<AccountType>(existingAccountType || 'player');
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authError, setAuthError] = useState('');

  // Facebook-style essentials + IGN & Game UID
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('Bangladesh');
  const [primaryGame, setPrimaryGame] = useState(games[0] || 'Valorant');
  const [ign, setIgn] = useState('');
  const [uidInGame, setUidInGame] = useState('');
  const [teamName, setTeamName] = useState('');

  const [avatarUrl, setAvatarUrl] = useState(firebaseUser?.photoURL || '');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [detectingLoc, setDetectingLoc] = useState(false);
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
        setAuthMessage(
          'Account created! Verify your email via the link sent to your inbox, then click I Verified.'
        );
      } else {
        await loginWithEmail(email.trim(), password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication error.';
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Please use Google Sign-In above.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    setUploadingMedia(true);
    setAuthError('');
    try {
      const res = await uploadMediaFile(file, file.name);
      setAvatarUrl(res.url);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDetectLocation = async () => {
    setDetectingLoc(true);
    setAuthError('');
    try {
      const loc = await detectBrowserLocation();
      setCity(loc.city);
      setCountry(loc.country);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not detect area.');
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const role: AccountType = existingAccountType || selectedRole;

    const cleanName = displayName.trim();
    const cleanCity = city.trim();
    const cleanCountry = country.trim() || 'Bangladesh';
    const inferredRegion = inferRegionFromCountry(cleanCountry);

    if (cleanName.length < 2) {
      setAuthError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (role === 'player') {
      if (ign.trim().length < 2) {
        setAuthError('Please enter your In-Game Name (IGN).');
        return;
      }
      if (!uidInGame.trim()) {
        setAuthError('Please enter your Game UID / Player ID.');
        return;
      }
    } else if (teamName.trim().length < 2) {
      setAuthError('Please enter your Team Name.');
      return;
    }

    setSavingProfile(true);
    setAuthError('');
    try {
      await createUserAccount({
        uid: firebaseUser.uid,
        email: firebaseUser.email || 'user@strikr.gg',
        accountType: role,
        displayName: cleanName,
        photoUrl: avatarUrl || firebaseUser.photoURL || undefined,
      });

      if (role === 'player') {
        const autoUsername = `${ign.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '')}_${firebaseUser.uid.slice(0, 4)}`;
        await savePlayerProfile(
          firebaseUser.uid,
          {
            displayName: cleanName,
            ign: ign.trim(),
            username: autoUsername,
            avatarUrl: avatarUrl || firebaseUser.photoURL || ASSETS.avatarAce,
            coverUrl: ASSETS.arenaHero,
            primaryGame,
            games: [primaryGame],
            uidInGame: uidInGame.trim(),
            preferredRole: PLAYER_ROLES[0],
            competitiveLevel: 'Amateur',
            experienceYears: 'New Player',
            availability: 'Looking for Team',
            city: cleanCity,
            country: cleanCountry,
            region: inferredRegion,
            bio: '',
          },
          true
        );
      } else {
        const teamId = makeId('team');
        const cleanTeam = teamName.trim();
        const autoHandle = `${cleanTeam.toLowerCase().replace(/[^a-z0-9_.]/g, '')}_${firebaseUser.uid.slice(0, 4)}`;
        await saveTeamProfile(
          teamId,
          firebaseUser.uid,
          {
            managerName: cleanName,
            teamName: cleanTeam,
            teamUsername: autoHandle,
            orgName: cleanTeam,
            logoUrl: avatarUrl || ASSETS.teamLogoValkyrie,
            coverUrl: ASSETS.teamCover,
            gameCategory: primaryGame,
            description: `${cleanTeam} · ${primaryGame} squad${cleanCity ? ` based in ${cleanCity}` : ''}.`,
            city: cleanCity,
            country: cleanCountry,
            region: inferredRegion,
            establishedDate: '2026',
            isRecruiting: true,
            requiredRoles: [PLAYER_ROLES[0]],
            competitiveLevel: 'Amateur',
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

  // Case 1: Email verification pending
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#06080F] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-[#111625] border border-white/10 p-6 space-y-5">
          <div className="w-12 h-12 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
            <Mail className="w-6 h-6 text-violet-400" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-white">Verify Your Email</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              We sent a verification link to <span className="text-white font-medium">{firebaseUser.email}</span>. Click it, then tap Continue.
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
              className="min-h-[40px] w-full rounded-xl text-xs text-slate-400 hover:text-white"
            >
              Sign Out & Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Quick Facebook-style Profile Setup + IGN & Game UID
  if (firebaseUser && needsProfileSetup) {
    const activeRole = existingAccountType || selectedRole;

    return (
      <div className="min-h-screen bg-[#06080F] py-8 px-4 flex items-center justify-center">
        <div className="max-w-lg w-full rounded-2xl bg-[#111625] border border-white/10 p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-sky-400">Quick Setup</p>
              <h1 className="font-display text-2xl font-bold text-white mt-0.5">
                Create Your Profile
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Add your basic info, nearby area, and game ID to connect with players around you.
              </p>
            </div>
            <button
              type="button"
              onClick={() => logoutUser()}
              className="text-xs text-slate-400 hover:text-white shrink-0"
            >
              Sign out
            </button>
          </div>

          {!existingAccountType && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#080C16] border border-white/10">
              <button
                type="button"
                onClick={() => setSelectedRole('player')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  activeRole === 'player'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Gamepad2 className="w-4 h-4" /> Player
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('manager')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  activeRole === 'manager'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Shield className="w-4 h-4" /> Team Manager
              </button>
            </div>
          )}

          <form onSubmit={handleCompleteProfile} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                {activeRole === 'player' ? 'Full Name *' : 'Your Name *'}
              </span>
              <input
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Rafiqul Islam"
                className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
              />
            </label>

            {activeRole === 'player' ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">In-Game Name (IGN) *</span>
                    <input
                      required
                      minLength={2}
                      value={ign}
                      onChange={(e) => setIgn(e.target.value)}
                      placeholder="e.g. KairoACE"
                      className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">Game UID *</span>
                    <input
                      required
                      value={uidInGame}
                      onChange={(e) => setUidInGame(e.target.value)}
                      placeholder="e.g. 5198420911"
                      className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm font-mono text-white focus:outline-none focus:border-violet-500"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Primary Game *</span>
                  <select
                    value={primaryGame}
                    onChange={(e) => setPrimaryGame(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white"
                  >
                    {games.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Team / Squad Name *</span>
                  <input
                    required
                    minLength={2}
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Dhaka Strikers"
                    className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-sky-500"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">Game Category *</span>
                  <select
                    value={primaryGame}
                    onChange={(e) => setPrimaryGame(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white"
                  >
                    {games.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="space-y-2 rounded-xl bg-[#080C16]/70 border border-white/[0.08] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                  Your Area / City (for nearby players) *
                </span>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detectingLoc}
                  className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1"
                >
                  <Crosshair className="w-3 h-3" />
                  {detectingLoc ? 'Detecting...' : 'Detect GPS'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  minLength={2}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Area / City (e.g. Mirpur, Dhaka)"
                  className="w-full min-h-[42px] rounded-xl bg-[#0F1524] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
                <input
                  required
                  minLength={2}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Country (e.g. Bangladesh)"
                  className="w-full min-h-[42px] rounded-xl bg-[#0F1524] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <label className="min-h-[44px] rounded-xl bg-[#080C16] border border-dashed border-white/15 hover:border-violet-500/50 px-3.5 py-2.5 flex items-center justify-between cursor-pointer">
              <span className="text-xs text-slate-300 flex items-center gap-2">
                <Upload className="w-4 h-4 text-violet-400" />
                {activeRole === 'player' ? 'Profile Photo (Optional)' : 'Team Logo (Optional)'}
              </span>
              <span className="text-xs text-emerald-400 font-medium">
                {uploadingMedia ? 'Uploading...' : avatarUrl ? 'Ready' : 'Choose'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleUploadAvatar(e.target.files?.[0])}
              />
            </label>

            {authError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={savingProfile || uploadingMedia}
              className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-violet-600 to-sky-600 hover:from-violet-500 hover:to-sky-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 transition-all"
            >
              {savingProfile ? 'Creating Account...' : 'Continue to STRIKR'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Case 3: Facebook-style Split Login / Signup Landing
  return (
    <div className="min-h-screen bg-[#06080F] text-slate-100 flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <img
        src={ASSETS.arenaHero}
        alt="Esports Arena"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-br from-[#06080F]/90 via-[#06080F]/85 to-[#0B1022]/95 pointer-events-none" />

      <div className="relative z-10 max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Brand Intro (Facebook-style clean overview) */}
        <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-400">
            <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-tr from-violet-500 to-sky-400" />
            <span>STRIKR</span>
            <span aria-hidden="true">·</span>
            <span>Esports Social Network</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white [text-wrap:balance]">
            Connect with nearby players, squads &amp; local tournaments
          </h1>

          <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto lg:mx-0 leading-relaxed">
            Find gamers in your area, share highlights &amp; reels, send friend requests, and chat directly with teammates and local teams.
          </p>

          <div className="grid grid-cols-3 gap-4 max-w-md mx-auto lg:mx-0 pt-2">
            <div>
              <p className="font-mono text-xl font-bold text-white">Nearby</p>
              <p className="text-xs text-slate-400">Area Discovery</p>
            </div>
            <div>
              <p className="font-mono text-xl font-bold text-violet-400">Reels</p>
              <p className="text-xs text-slate-400">Clips &amp; Highlights</p>
            </div>
            <div>
              <p className="font-mono text-xl font-bold text-sky-400">1:1</p>
              <p className="text-xs text-slate-400">Friends &amp; Chat</p>
            </div>
          </div>
        </div>

        {/* Right Sign In / Sign Up Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-[#111625]/95 backdrop-blur-md border border-white/10 p-6 sm:p-7 space-y-5 shadow-2xl">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                {authMode === 'signin'
                  ? 'Sign In'
                  : authMode === 'signup'
                  ? 'Create New Account'
                  : 'Reset Password'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {authMode === 'signup'
                  ? 'Quick signup — add your name, area, IGN & Game UID next.'
                  : 'Log in to see nearby players, reels, and messages.'}
              </p>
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
              <span>or with email</span>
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
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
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
                    className="w-full min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-violet-500"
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
                className="w-full min-h-[46px] rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'signin'
                  ? 'Sign In'
                  : authMode === 'signup'
                  ? 'Create Account'
                  : 'Send Reset Link'}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-white/10">
              {authMode === 'signin' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthMessage('');
                      setAuthMode('signup');
                    }}
                    className="font-semibold text-sky-400 hover:text-sky-300 pt-2"
                  >
                    Create new account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthMessage('');
                      setAuthMode('forgot');
                    }}
                    className="hover:text-white pt-2"
                  >
                    Forgot password?
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError('');
                    setAuthMessage('');
                    setAuthMode('signin');
                  }}
                  className="font-semibold text-sky-400 hover:text-sky-300 pt-2"
                >
                  Already have an account? Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
