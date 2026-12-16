import { CORE_BLOCKLIST } from './blocklist';
import { domains, RuleError, type SourceInfo } from './listImport';

export const STRICT_DOMAINS = new Set([
  'criteo.com',
  'criteo.net',
  'taboola.com',
  'outbrain.com',
  'hotjar.com',
  'fullstory.com',
]);
export type Profile = 'balanced' | 'strict' | 'custom';
export interface FocusWindow {
  days: number[];
  start: string;
  end: string;
  domains: string[];
}
export interface Focus {
  enabled: boolean;
  timeZone: string;
  windows: FocusWindow[];
  pausedUntil: number;
}
export interface Policy {
  profile: Profile;
  custom: { core: boolean; imported: boolean; domains: string[] };
  focus: Focus;
}
export interface RuleState extends Policy {
  revision: number;
  manual: string[];
  allow: string[];
  imported: string[];
  sources: SourceInfo[];
}

export function defaultState(): RuleState {
  return {
    revision: 0,
    manual: [],
    allow: [],
    imported: [],
    sources: [],
    profile: 'balanced',
    custom: { core: true, imported: true, domains: [] },
    focus: { enabled: false, timeZone: 'UTC', windows: [], pausedUntil: 0 },
  };
}

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function formatter(timeZone: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
}

export function configure(policy: Policy, input: Partial<Policy>, now = Date.now()): Policy {
  const profile = input.profile === undefined ? policy.profile : input.profile;
  const custom = input.custom === undefined ? policy.custom : input.custom;
  const focus = input.focus === undefined ? policy.focus : input.focus;
  if (
    !['balanced', 'strict', 'custom'].includes(profile) ||
    !custom ||
    typeof custom.core !== 'boolean' ||
    typeof custom.imported !== 'boolean'
  )
    throw new RuleError('Invalid profile');
  if (
    !focus ||
    typeof focus.enabled !== 'boolean' ||
    typeof focus.timeZone !== 'string' ||
    !Number.isSafeInteger(focus.pausedUntil) ||
    focus.pausedUntil < 0 ||
    focus.pausedUntil > now + 86_400_000 ||
    !Array.isArray(focus.windows) ||
    focus.windows.length > 16 ||
    (focus.enabled && !focus.windows.length)
  )
    throw new RuleError('Invalid focus schedule');
  try {
    formatter(focus.timeZone);
  } catch {
    throw new RuleError('Unknown time zone');
  }
  const windows = focus.windows.map((w) => {
    if (
      !w ||
      !Array.isArray(w.days) ||
      !w.days.length ||
      w.days.length > 7 ||
      !w.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) ||
      typeof w.start !== 'string' ||
      typeof w.end !== 'string' ||
      !timePattern.test(w.start) ||
      !timePattern.test(w.end) ||
      w.start === w.end
    )
      throw new RuleError('Invalid focus window');
    return { days: [...new Set(w.days)], start: w.start, end: w.end, domains: domains(w.domains, 100) };
  });
  return {
    profile,
    custom: { core: custom.core, imported: custom.imported, domains: domains(custom.domains, 500, 0) },
    focus: { enabled: focus.enabled, timeZone: focus.timeZone, pausedUntil: focus.pausedUntil, windows },
  };
}

/** Represent wall time as UTC milliseconds, keeping local calendar fields intact. */
function wallClock(fmt: Intl.DateTimeFormat, ms: number): number {
  const parts: Record<string, number> = {};
  for (const p of fmt.formatToParts(ms)) if (p.type !== 'literal') parts[p.type] = Number(p.value);
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
}

function activeDomains(focus: Focus, fmt: Intl.DateTimeFormat, ms: number): Set<string> {
  const result = new Set<string>();
  if (!focus.enabled || ms < focus.pausedUntil) return result;
  const date = new Date(wallClock(fmt, ms));
  const day = date.getUTCDay();
  const time = date.toISOString().slice(11, 16);
  for (const w of focus.windows) {
    // The days belong to the start of the interval, even when it crosses midnight.
    const active =
      w.start < w.end
        ? w.days.includes(day) && time >= w.start && time < w.end
        : (time >= w.start && w.days.includes(day)) || (time < w.end && w.days.includes((day + 6) % 7));
    if (active) for (const d of w.domains) result.add(d);
  }
  return result;
}

/** Admin only. Check local boundaries under both offsets and clock changes themselves.
 * A skipped or repeated hour is handled by evaluating actual instants on each side. */
export function nextTransition(focus: Focus, now = Date.now()): string | null {
  if (!focus.enabled) return null;
  const fmt = formatter(focus.timeZone);
  const minute = 60_000,
    day = 86_400_000;
  const from = Math.floor(Math.max(now, focus.pausedUntil) / minute) * minute;
  const wall = wallClock(fmt, from);
  const offsets = new Set([wall - from]);
  const candidates = new Set([focus.pausedUntil]);
  const stride = day / 4;
  for (let end = from + stride; end <= from + 15 * day; end += stride) {
    let low = end - stride,
      high = end;
    const offset = wallClock(fmt, end) - end;
    if (offset === wallClock(fmt, low) - low) continue;
    offsets.add(offset);
    while (high - low > minute) {
      const mid = low + Math.floor((high - low) / (minute * 2)) * minute;
      if (wallClock(fmt, mid) - mid === offset) high = mid;
      else low = mid;
    }
    candidates.add(high);
  }
  for (let i = -1; i <= 15; i++) {
    const midnight = (Math.floor(wall / day) + i) * day;
    for (const w of focus.windows) {
      if (!w.days.includes(new Date(midnight).getUTCDay())) continue;
      for (const t of [w.start, w.end]) {
        const local =
          midnight +
          (t === w.end && w.end < w.start ? day : 0) +
          (Number(t.slice(0, 2)) * 60 + Number(t.slice(3))) * minute;
        for (const offset of offsets) candidates.add(local - offset);
      }
    }
  }
  for (const t of [...candidates].sort((a, b) => a - b)) {
    if (t <= now) continue;
    const before = activeDomains(focus, fmt, t - 1),
      after = activeDomains(focus, fmt, t);
    if (before.size !== after.size || [...before].some((d) => !after.has(d)))
      return new Date(t).toISOString();
  }
  return null;
}

export type Source = 'allow' | 'manual' | 'focus' | 'import' | 'core' | 'none';
export interface Decision {
  domain: string;
  blocked: boolean;
  source: Source;
  matched: string | null;
  priority: number;
}
export function compilePolicy(state: RuleState) {
  const { profile, custom, focus } = state;
  const allow = new Set(state.allow);
  const manual = new Set(state.manual);
  if (profile === 'custom') for (const d of custom.domains) manual.add(d);
  const imported = new Set(profile === 'custom' && !custom.imported ? [] : state.imported);
  const core = profile === 'custom' && !custom.core ? new Set<string>() : CORE_BLOCKLIST;
  const fmt = focus.enabled ? formatter(focus.timeZone) : null;
  let minute = -1,
    focused = new Set<string>();
  return (value: string, now = Date.now()): Decision => {
    if (fmt && now >= focus.pausedUntil && minute !== Math.floor(now / 60_000)) {
      minute = Math.floor(now / 60_000);
      focused = activeDomains(focus, fmt, now);
    }
    const domain = value.toLowerCase().replace(/\.$/, '');
    const parts = domain.split('.');
    const suffixes = parts
      .slice(0, Math.max(1, parts.length - 1))
      .map((_, i) => parts.slice(i).join('.'));
    function match(set: Set<string>) {
      return suffixes.find((d) => set.has(d));
    }
    function decision(source: Source, matched: string | null, priority: number): Decision {
      return { domain, source, matched, priority, blocked: source !== 'allow' && source !== 'none' };
    }
    let rule = match(allow);
    if (rule) return decision('allow', rule, 1);
    if ((rule = match(manual))) return decision('manual', rule, 2);
    if (now >= focus.pausedUntil && (rule = match(focused))) return decision('focus', rule, 3);
    if ((rule = match(imported))) return decision('import', rule, 4);
    if ((rule = match(core)) || (profile === 'strict' && (rule = match(STRICT_DOMAINS))))
      return decision('core', rule, 5);
    return decision('none', null, 6);
  };
}
