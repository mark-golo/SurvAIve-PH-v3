const VICTIM_KEY     = 'survAIve-victim-theme'
const RESP_KEY       = 'survAIve-resp-theme'
const ADMIN_KEY      = 'survAIve-admin-theme'
const AGENCY_KEY     = 'survAIve-agency-theme'
const SUPERADMIN_KEY = 'survAIve-superadmin-theme'

/**
 * Resolves a stored theme value ('dark' | 'light' | 'system') to an effective
 * theme ('dark' | 'light') by reading the OS preference for 'system'.
 */
export function resolveTheme(stored) {
  if (stored === 'system') {
    try {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch { return 'light' }
  }
  return stored ?? 'light'
}

/** Returns stored theme ('dark' | 'light' | 'system', default 'light') — victim. */
export const getVictimTheme = () => {
  try { return localStorage.getItem(VICTIM_KEY) ?? 'light' } catch { return 'light' }
}
export const saveVictimTheme = (v) => {
  try { localStorage.setItem(VICTIM_KEY, v) } catch {}
}

/** Returns stored theme ('dark' | 'light' | 'system', default 'light') — responder. */
export const getResponderTheme = () => {
  try { return localStorage.getItem(RESP_KEY) ?? 'light' } catch { return 'light' }
}
export const saveResponderTheme = (v) => {
  try { localStorage.setItem(RESP_KEY, v) } catch {}
}

/** Returns stored theme ('dark' | 'light' | 'system', default 'light') — admin. */
export const getAdminTheme = () => {
  try { return localStorage.getItem(ADMIN_KEY) ?? 'light' } catch { return 'light' }
}
export const saveAdminTheme = (v) => {
  try { localStorage.setItem(ADMIN_KEY, v) } catch {}
}

/** Returns stored theme ('dark' | 'light' | 'system', default 'light') — agency. */
export const getAgencyTheme = () => {
  try { return localStorage.getItem(AGENCY_KEY) ?? 'light' } catch { return 'light' }
}
export const saveAgencyTheme = (v) => {
  try { localStorage.setItem(AGENCY_KEY, v) } catch {}
}

/** Returns stored theme ('dark' | 'light' | 'system', default 'light') — superadmin. */
export const getSuperAdminTheme = () => {
  try { return localStorage.getItem(SUPERADMIN_KEY) ?? 'light' } catch { return 'light' }
}
export const saveSuperAdminTheme = (v) => {
  try { localStorage.setItem(SUPERADMIN_KEY, v) } catch {}
}

const CAMP_KEY = 'survAIve-camp-theme'

/** Returns stored theme ('dark' | 'light' | 'system', default 'light') — camp_manager. */
export const getCampManagerTheme = () => {
  try { return localStorage.getItem(CAMP_KEY) ?? 'light' } catch { return 'light' }
}
export const saveCampManagerTheme = (v) => {
  try { localStorage.setItem(CAMP_KEY, v) } catch {}
}
