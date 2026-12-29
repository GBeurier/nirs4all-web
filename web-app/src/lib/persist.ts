// Session persistence — survive a page reload without losing work. The user's
// edited pipeline, an imported .n4a model, and the active bundled sample are
// kept in localStorage so relaunching restores the session. This is pure
// frontend UI state (reproducibility/lineage live in dag-ml); large uploaded
// matrices are intentionally NOT persisted (localStorage is small) — only the
// bundled-sample id is, so demo sessions restore in full and uploads are
// re-dropped. Typed arrays in the fitted model round-trip via the n4a codec.
import { normalizeImportedPipeline } from '@/components/pipeline/_helpers'
import { SAMPLES, type SampleId } from '@/data/samples'
import { trainingRowSteps } from '@/engine/orchestrate'
import { parseFeatureIdentity } from '@/engine/feature-identity'
import type { PipelineDSL } from '@/engine/types'
import { deserializeTyped, type LoadedModel, serializeTyped } from './n4a'

const KEY = 'nirs4all-web:session:v4'

export function hasEarlierSession(): boolean {
  try {
    return ['v1', 'v2', 'v3'].some(version => localStorage.getItem('nirs4all-web:session:' + version) !== null)
  } catch {
    return false
  }
}

const SAMPLE_IDS: SampleId[] = SAMPLES.map((s) => s.id)

export interface Session {
  pipeline?: PipelineDSL
  model?: LoadedModel | null
  sampleId?: SampleId | null
  /** Private project models never enter browser persistence. */
  modelOrigin?: 'local' | 'server'
}

// Restored data is untrusted (manual edits, a catalog that dropped an operator
// between versions, a half-written value): the reader of pipeline files checks it
// before it reaches the editor/run/predict, else fall back to defaults.
function validPipeline(p: unknown): PipelineDSL | undefined {
  try {
    return normalizeImportedPipeline(p)
  } catch {
    return undefined
  }
}
function sessionOnly(model: LoadedModel['model']) {
  return (model.state as { external?: boolean } | null)?.external || trainingRowSteps(model).length > 0
}

function validModel(m: unknown): LoadedModel | undefined {
  if (!m || typeof m !== 'object') return undefined
  const lm = m as LoadedModel
  const fp = lm.model
  // Archive bytes are deliberately session-only: localStorage is neither a
  // bounded binary artifact store nor an authority for portable archives.
  if (!fp || typeof fp !== 'object' || !fp.dsl || !fp.state || typeof fp.nFeatures !== 'number') return undefined
  try {
    if (sessionOnly(fp) || !(typeof (fp.state as { core?: unknown }).core === 'string' || (fp.state as { nativeRefit?: unknown }).nativeRefit)) return undefined
    parseFeatureIdentity(fp.features, fp.nFeatures)
  } catch {
    return undefined
  }
  // A model saved before the n4m role API (retired DSL tokens, number-array
  // state) no longer matches the catalog: drop it, the user retrains.
  if (!validPipeline(fp.dsl)) return undefined
  return lm
}
const validSampleId = (s: unknown): SampleId | undefined => (typeof s === 'string' && (SAMPLE_IDS as string[]).includes(s) ? (s as SampleId) : undefined)

/** Restore the persisted session, validated against the catalog (empty object if
 *  none / unavailable / corrupt / stale). Invalid parts are dropped, not thrown. */
export function loadSession(): Session {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const s = deserializeTyped<Session>(raw)
    if (!s || typeof s !== 'object') return {}
    if (s.modelOrigin === 'server') {
      clearServerSessionModel()
      return { pipeline: validPipeline(s.pipeline), model: null, sampleId: validSampleId(s.sampleId), modelOrigin: 'server' }
    }
    return { pipeline: validPipeline(s.pipeline), model: s.model === null ? null : validModel(s.model), sampleId: validSampleId(s.sampleId) }
  } catch {
    return {} // private mode / quota / corrupt JSON — start fresh, never throw
  }
}

/** Persist the session. A model larger than the browser's quota is left out: the pipeline
 *  still comes back, and never beside the model of an earlier run. */
export function saveSession(s: Session): void {
  const model = s.modelOrigin === 'server' || s.model && sessionOnly(s.model.model) ? null : s.model
  for (const kept of [model, null]) {
    try {
      localStorage.setItem(KEY, serializeTyped({ ...s, model: kept }))
      return
    } catch {
      /* quota, or storage disabled */
    }
  }
}

/** Remove only a server-origin persisted model; retain the user's pipeline/sample. */
export function clearServerSessionModel(): void {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return
    const s = deserializeTyped<Session>(raw)
    if (s?.modelOrigin !== 'server') return
    localStorage.setItem(KEY, serializeTyped({ ...s, model: null, modelOrigin: 'local' }))
  } catch {
    /* best-effort storage, as for session save/load */
  }
}

/** Forget the persisted session (the "start over" affordance). */
export function clearSession(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* non-fatal */
  }
}

// ── light/dark theme (the studio chrome ships a real dark mode) ──────────────
// Pure frontend UI state: a `dark` class on <html> + a localStorage flag, read
// once on boot so the choice survives reloads. Defaults to light.
const THEME_KEY = 'nirs4all-web:theme:v1'
export type Theme = 'light' | 'dark'

export function loadTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    return stored === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

/** Apply the theme (toggle the `.dark` class on <html>) and persist it. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    /* non-fatal */
  }
}
