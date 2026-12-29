/**
 * tuning: change a game's numbers while it's being played, by a thumb on a slider or from somewhere
 * else by the device's short code. Pure (no DOM): the dials, their history, and listening for changes.
 * What goes on the screen is `@qcfailed/kit/tuning/browser`; the Cloudflare Pages Function that hands
 * over changes is `@qcfailed/kit/tuning/endpoint`.
 *
 * From Snow Day (Dec 2026), where it tuned the car's steering on a phone, mid-drive.
 */
export {
  CODE,
  CODE_WORDS,
  dialProblems,
  readAt,
  say,
  tidy,
  tuningProblems,
  writeAt,
  type Dial,
  type DialGroup,
  type Turned,
  type TuningRules,
} from './dials.ts';
export { Tuner, type Hand, type How, type Move, type Stand } from './tuner.ts';
export {
  Listener,
  obey,
  siteSource,
  type Answer,
  type Hearing,
  type ListenerHooks,
  type Sent,
  type Source,
  type Watched,
} from './remote.ts';
