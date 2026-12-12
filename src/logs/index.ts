/**
 * logs: a playtest logger and the log export a phone sends home. Pure (no DOM, no three.js).
 * The browser half (IndexedDB, errors, sending, saving a file) is `@qcfailed/kit/logs/browser`;
 * the Cloudflare Pages Function that takes uploads is `@qcfailed/kit/logs/endpoint`.
 */
export {
  EventLogger,
  MemorySink,
  noLog,
  systemClock,
  type Clock,
  type EventSink,
  type Log,
  type LogEvent,
} from './logger.ts';
export {
  buildLabel,
  byteLength,
  checkLogExport,
  CODE_LETTERS,
  fitExport,
  logExportJson,
  uploadCode,
  uploadKey,
  type LogCheck,
  type LogExport,
  type UploadRules,
} from './upload.ts';
