import { Friendship, PlayerProfile, TeamProfile } from '../types/esports';
import { getFriendshipId } from './esportsService';

export type ProximityTier = 'city' | 'country' | 'region' | 'game' | 'community';

export interface NearbyCandidate {
  key: string;
  kind: 'player' | 'team';
  uid: string;
  targetId: string;
  name: string;
  subtitle: string;
  avatarUrl?: string;
  coverUrl?: string;
  isVerified: boolean;
  game: string;
  city?: string;
  country?: string;
  region: string;
  score: number;
  tier: ProximityTier;
  reasonLabel: string;
  player?: PlayerProfile;
  team?: TeamProfile;
}

export function inferRegionFromCountry(country: string): string {
  const c = country.trim().toLowerCase();
  if (!c) return 'South Asia';
  if (/(bangladesh|india|pakistan|nepal|sri lanka|bhutan|maldives)/.test(c)) {
    return 'South Asia';
  }
  if (/(indonesia|malaysia|singapore|thailand|vietnam|philippines|myanmar|cambodia|brunei)/.test(c)) {
    return 'SEA';
  }
  if (/(united states|usa|canada|mexico)/.test(c)) {
    return 'NA';
  }
  if (/(uk|united kingdom|england|germany|france|spain|italy|poland|sweden|denmark|netherlands|turkey|russia|ukraine|portugal|norway|finland)/.test(c)) {
    return 'EU';
  }
  if (/(saudi|uae|emirates|egypt|qatar|kuwait|bahrain|oman|jordan|morocco|iraq|algeria|tunisia)/.test(c)) {
    return 'MENA';
  }
  if (/(korea|japan|china|taiwan|hong kong)/.test(c)) {
    return 'East Asia';
  }
  if (/(brazil|argentina|chile|peru|colombia|ecuador|uruguay)/.test(c)) {
    return 'LATAM';
  }
  return 'South Asia';
}

export async function detectBrowserLocation(): Promise<{
  city: string;
  country: string;
  region: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Location detection is not supported on this device.');
  }

  const coords = await new Promise<GeolocationCoordinates>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. Type your area/city manually below.'));
        } else {
          reject(new Error('Could not detect GPS location. Please type your area/city manually.'));
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });

  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
    coords.latitude
  )}&longitude=${encodeURIComponent(coords.longitude)}&localityLanguage=en`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Could not resolve your city name. Please enter your area/city manually.');
  }

  const data = (await res.json()) as {
    locality?: string;
    city?: string;
    principalSubdivision?: string;
    countryName?: string;
  };

  const parts = [data.locality, data.city, data.principalSubdivision]
    .map((v) => (v || '').trim())
    .filter(Boolean);
  const uniqueParts: string[] = [];
  for (const part of parts) {
    if (!uniqueParts.some((u) => u.toLowerCase() === part.toLowerCase())) {
      uniqueParts.push(part);
    }
  }

  const city = uniqueParts.slice(0, 2).join(', ');
  const country = (data.countryName || 'Bangladesh').trim();
  const region = inferRegionFromCountry(country);

  if (!city) {
    throw new Error('Area name unavailable. Please enter your city/area manually.');
  }

  return { city, country, region };
}

function tokenizeLocation(value?: string): string[] {
  if (!value) return [];
  return value
    .toLowerCase()
    .split(/[\s,./\-|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function evaluateLocationProximity(opts: {
  myCity?: string;
  myCountry?: string;
  myRegion?: string;
  myGame?: string;
  targetCity?: string;
  targetCountry?: string;
  targetRegion?: string;
  targetGame?: string;
}): {
  score: number;
  tier: ProximityTier;
  reasonLabel: string;
} {
  const myCityNorm = (opts.myCity || '').trim().toLowerCase();
  const targetCityNorm = (opts.targetCity || '').trim().toLowerCase();
  const myCityTokens = tokenizeLocation(opts.myCity);
  const targetCityTokens = tokenizeLocation(opts.targetCity);

  const cityOverlap =
    Boolean(myCityNorm && targetCityNorm) &&
    (myCityNorm === targetCityNorm ||
      myCityTokens.some((tok) => targetCityTokens.includes(tok)));

  const myCountryNorm = (opts.myCountry || '').trim().toLowerCase();
  const targetCountryNorm = (opts.targetCountry || '').trim().toLowerCase();
  const sameCountry =
    Boolean(myCountryNorm && targetCountryNorm && myCountryNorm !== 'global') &&
    myCountryNorm === targetCountryNorm;

  const myRegionNorm = (opts.myRegion || '').trim().toLowerCase();
  const targetRegionNorm = (opts.targetRegion || '').trim().toLowerCase();
  const sameRegion = Boolean(myRegionNorm && targetRegionNorm) && myRegionNorm === targetRegionNorm;

  const myGameNorm = (opts.myGame || '').trim().toLowerCase();
  const targetGameNorm = (opts.targetGame || '').trim().toLowerCase();
  const sameGame = Boolean(myGameNorm && targetGameNorm) && myGameNorm === targetGameNorm;

  let score = 0;
  let tier: ProximityTier = 'community';
  let reasonLabel = opts.targetCity?.trim()
    ? `${opts.targetCity.trim()} · ${opts.targetGame || opts.targetRegion || 'Active'}`
    : `${opts.targetCountry || opts.targetRegion || 'Active'} · ${opts.targetGame || 'STRIKR'}`;

  if (cityOverlap) {
    score += 120;
    tier = 'city';
    const cityLabel = opts.targetCity?.trim() || opts.myCity?.trim() || 'Same Area';
    reasonLabel = sameGame ? `Nearby · ${cityLabel} · ${opts.targetGame}` : `Nearby · ${cityLabel}`;
  } else if (sameCountry) {
    score += 55;
    tier = 'country';
    reasonLabel = opts.targetCity?.trim()
      ? `${opts.targetCity.trim()}, ${opts.targetCountry}`
      : `Near you in ${opts.targetCountry}`;
  } else if (sameRegion) {
    score += 25;
    tier = 'region';
    reasonLabel = opts.targetCity?.trim()
      ? `${opts.targetCity.trim()} · ${opts.targetRegion}`
      : `${opts.targetRegion} Region`;
  }

  if (sameGame) {
    score += 18;
    if (tier === 'community') {
      tier = 'game';
      reasonLabel = `Plays ${opts.targetGame}${opts.targetCity ? ` · ${opts.targetCity}` : ''}`;
    }
  }

  if (opts.targetCity?.trim()) {
    score += 2;
  }

  return { score, tier, reasonLabel };
}

export function getNearbySuggestions(opts: {
  currentUid: string;
  myPlayerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  players: PlayerProfile[];
  teams: TeamProfile[];
  friendships: Friendship[];
  dismissedKeys?: Set<string>;
  limitCount?: number;
}): NearbyCandidate[] {
  const {
    currentUid,
    myPlayerProfile,
    myTeam,
    players,
    teams,
    friendships,
    dismissedKeys,
    limitCount = 16,
  } = opts;

  const myCity = myPlayerProfile?.city || myTeam?.city || '';
  const myCountry = myPlayerProfile?.country || myTeam?.country || '';
  const myRegion = myPlayerProfile?.region || myTeam?.region || '';
  const myGame = myPlayerProfile?.primaryGame || myTeam?.gameCategory || '';

  const friendshipMap: Record<string, Friendship> = {};
  friendships.forEach((f) => {
    friendshipMap[f.friendshipId] = f;
  });

  const candidates: NearbyCandidate[] = [];

  for (const p of players) {
    if (p.uid === currentUid || p.isSuspended) continue;
    const key = `player_${p.uid}`;
    if (dismissedKeys?.has(key)) continue;

    const fs = friendshipMap[getFriendshipId(currentUid, p.uid)];
    if (fs?.status === 'accepted') continue;

    const prox = evaluateLocationProximity({
      myCity,
      myCountry,
      myRegion,
      myGame,
      targetCity: p.city,
      targetCountry: p.country,
      targetRegion: p.region,
      targetGame: p.primaryGame,
    });

    candidates.push({
      key,
      kind: 'player',
      uid: p.uid,
      targetId: p.uid,
      name: p.ign || p.displayName,
      subtitle: `${p.displayName}${p.city ? ` · ${p.city}` : ''}`,
      avatarUrl: p.avatarUrl,
      coverUrl: p.coverUrl,
      isVerified: p.isVerified,
      game: p.primaryGame,
      city: p.city,
      country: p.country,
      region: p.region,
      score: prox.score + Math.min(10, Math.floor((p.hypeScore || 0) / 25)),
      tier: prox.tier,
      reasonLabel: prox.reasonLabel,
      player: p,
    });
  }

  for (const t of teams) {
    if (t.managerUid === currentUid || t.isSuspended) continue;
    const key = `team_${t.teamId}`;
    if (dismissedKeys?.has(key)) continue;

    const fs = friendshipMap[getFriendshipId(currentUid, t.managerUid)];
    if (fs?.status === 'accepted') continue;

    const prox = evaluateLocationProximity({
      myCity,
      myCountry,
      myRegion,
      myGame,
      targetCity: t.city,
      targetCountry: t.country,
      targetRegion: t.region,
      targetGame: t.gameCategory,
    });

    candidates.push({
      key,
      kind: 'team',
      uid: t.managerUid,
      targetId: t.teamId,
      name: t.teamName,
      subtitle: `${t.orgName}${t.city ? ` · ${t.city}` : ''}`,
      avatarUrl: t.logoUrl,
      coverUrl: t.coverUrl,
      isVerified: t.isVerified,
      game: t.gameCategory,
      city: t.city,
      country: t.country,
      region: t.region,
      score: prox.score + Math.min(10, Math.floor((t.hypeScore || 0) / 25)),
      tier: prox.tier,
      reasonLabel: prox.reasonLabel,
      team: t,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, limitCount);
}
