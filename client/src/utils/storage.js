const KEYS = {
  PLAYER_NAME: 'rsc_player_name',
  CAREER_STATS: 'rsc_career_stats',
  SETTINGS: 'rsc_settings',
  TAB_PLAYER_ID: 'rsc_tab_player_id',
  ACTIVE_ROOM: 'rsc_active_room_code',
};

const DEFAULT_STATS = {
  totalPoints: 0,
  correctGuesses: 0,
  wrongGuesses: 0,
  hintsUsed: 0,
  matchesPlayed: 0,
};

const DEFAULT_SETTINGS = {
  sfxEnabled: true,
  animationsEnabled: true,
  preferredMicId: '',
};

function createUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `player-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getPlayerName() {
  try {
    return localStorage.getItem(KEYS.PLAYER_NAME) || '';
  } catch {
    return '';
  }
}

export function setPlayerName(name) {
  try {
    const clean = String(name || '').trim();
    if (clean) {
      localStorage.setItem(KEYS.PLAYER_NAME, clean);
    } else {
      localStorage.removeItem(KEYS.PLAYER_NAME);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getTabPlayerId() {
  try {
    let id = sessionStorage.getItem(KEYS.TAB_PLAYER_ID);
    if (!id) {
      id = createUuid();
      sessionStorage.setItem(KEYS.TAB_PLAYER_ID, id);
    }
    return id;
  } catch {
    return createUuid();
  }
}

export function getActiveRoomCode() {
  try {
    return sessionStorage.getItem(KEYS.ACTIVE_ROOM) || '';
  } catch {
    return '';
  }
}

export function setActiveRoomCode(code) {
  try {
    if (code) {
      sessionStorage.setItem(KEYS.ACTIVE_ROOM, String(code).toUpperCase());
    } else {
      sessionStorage.removeItem(KEYS.ACTIVE_ROOM);
    }
  } catch {
    // Ignore
  }
}

export function getCareerStats() {
  try {
    const raw = localStorage.getItem(KEYS.CAREER_STATS);
    if (!raw) return { ...DEFAULT_STATS };
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function updateCareerStats(updater) {
  const current = getCareerStats();
  const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
  try {
    localStorage.setItem(KEYS.CAREER_STATS, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function resetCareerStats() {
  try {
    localStorage.setItem(KEYS.CAREER_STATS, JSON.stringify(DEFAULT_STATS));
  } catch {
    // Ignore
  }
  return { ...DEFAULT_STATS };
}

export function getSettings() {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
