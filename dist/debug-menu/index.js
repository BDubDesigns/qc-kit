import { logFile, saveFile, sendLogs } from "../logs/browser.js";
import { cornerOf, CornerPattern } from "./gesture.js";
import { debugMenuCss } from "./style.js";
export { cornerOf, CornerPattern, CORNERS, gestureProblems, } from "./gesture.js";
export { debugMenuCss } from "./style.js";
function el(tag, props = {}, children = []) {
    const element = document.createElement(tag);
    const { dataset, ...rest } = props;
    Object.assign(element, rest);
    if (dataset)
        Object.assign(element.dataset, dataset);
    element.append(...children);
    return element;
}
const STYLE_ID = 'qc-debug-style';
/**
 * Listens for the pattern on the window (capture phase, passive): it stops nothing, so every tap
 * still reaches the game. Returns a function that stops listening.
 */
export function watchCorners(area, rules, onPattern) {
    const pattern = new CornerPattern(rules);
    const onDown = (event) => {
        // A second finger is not a new tap.
        if (!event.isPrimary)
            return;
        const corner = cornerOf(event.clientX, event.clientY, area.getBoundingClientRect(), rules.cornerPx);
        if (pattern.tap(corner, event.timeStamp))
            onPattern();
    };
    window.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    return () => {
        window.removeEventListener('pointerdown', onDown, { capture: true });
    };
}
/** Builds the menu (hidden) and starts listening for the pattern. */
export function mountDebugMenu(options) {
    const { logger, build } = options;
    if (options.style !== false && !document.getElementById(STYLE_ID)) {
        document.head.append(el('style', { id: STYLE_ID, textContent: debugMenuCss }));
    }
    const status = el('p', { className: 'qc-debug-status', role: 'status' });
    const code = el('p', { className: 'qc-debug-code', ariaLabel: 'Log code' });
    const say = (message) => {
        status.textContent = message;
    };
    const count = el('p', { className: 'qc-debug-note', textContent: '' });
    const readLog = async () => {
        options.beforeExport?.();
        return logger.readAll();
    };
    const showCount = (events) => {
        const sessions = new Set(events.map((event) => event.session)).size;
        count.textContent = `${String(events.length)} events from ${String(sessions)} session${sessions === 1 ? '' : 's'} on this device`;
    };
    const sendButton = el('button', { type: 'button', textContent: 'Send logs' });
    const saveButton = el('button', { type: 'button', textContent: 'Save logs to a file' });
    const closeButton = el('button', {
        type: 'button',
        className: 'qc-debug-close',
        textContent: 'Close',
    });
    let sending;
    const send = () => {
        if (sending)
            return sending;
        sendButton.disabled = true;
        code.textContent = '';
        delete panel.dataset['sent'];
        say('Sending logs…');
        sending = readLog()
            .then((events) => {
            showCount(events);
            return sendLogs(events, build, options.upload, options.endpoint).then((result) => {
                logger.log('debug.send', { ...result, events: events.length });
                return result;
            });
        })
            .catch((error) => ({
            ok: false,
            error: `couldn't read the log (${String(error)})`,
            bytes: 0,
            dropped: 0,
        }))
            .then((result) => {
            sending = undefined;
            sendButton.disabled = false;
            if (result.ok) {
                code.textContent = result.code;
                panel.dataset['sent'] = result.code;
                const left = result.dropped > 0 ? ` (the oldest ${String(result.dropped)} left out)` : '';
                say(`Sent ✓ Tell Claude this code${left}:`);
            }
            else {
                panel.dataset['sent'] = 'failed';
                say(`Couldn't send: ${result.error}. Save logs to a file still works.`);
            }
            return result;
        });
        return sending;
    };
    sendButton.addEventListener('click', () => {
        void send();
    });
    // The file is built straight from the tap: phones only share right after one, so the log is
    // read when the menu opens and kept up as events come in.
    let events = [];
    let unsubscribe;
    saveButton.addEventListener('click', () => {
        options.beforeExport?.();
        logger.log('debug.saveFile', { events: events.length + 1 });
        const file = logFile(events, build, options.filePrefix);
        void saveFile(file).then((result) => {
            say(result === 'cancelled'
                ? 'Not saved'
                : `${result === 'shared' ? 'Shared' : 'Downloaded'} ${file.name}`);
        });
    });
    const sections = (options.sections ?? []).map((section) => el('section', { className: 'qc-debug-section' }, [
        el('h2', { textContent: section.title }),
        ...(section.note ? [el('p', { className: 'qc-debug-note', textContent: section.note })] : []),
        el('div', { className: 'qc-debug-row' }, section.items.map((item) => {
            const button = el('button', { type: 'button', textContent: item.label });
            button.addEventListener('click', () => {
                logger.log('debug.item', { section: section.title, item: item.label });
                item.run(say);
            });
            return button;
        })),
    ]));
    const panel = el('div', { className: 'qc-debug-panel', hidden: true, role: 'dialog', ariaLabel: 'Debug menu' }, [
        el('header', { className: 'qc-debug-header' }, [
            el('div', {}, [
                el('h1', { textContent: options.title ?? 'Debug' }),
                el('p', { className: 'qc-debug-build', textContent: build }),
            ]),
            closeButton,
        ]),
        status,
        code,
        el('div', { className: 'qc-debug-body' }, [
            el('section', { className: 'qc-debug-section' }, [
                el('h2', { textContent: 'Playtest logs' }),
                count,
                el('div', { className: 'qc-debug-row' }, [sendButton, saveButton]),
            ]),
            ...sections,
        ]),
    ]);
    const open = (via = 'call') => {
        if (!panel.hidden)
            return;
        panel.hidden = false;
        panel.scrollTop = 0;
        if (!sending) {
            say('');
            code.textContent = '';
        }
        logger.log('debug.open', { via });
        options.onOpen?.();
        count.textContent = 'Reading the log…';
        unsubscribe?.();
        const since = [];
        unsubscribe = logger.onLog((event) => since.push(event));
        void logger.readAll().then((all) => {
            const stored = new Set(all.map((event) => `${event.session}:${String(event.seq)}`));
            events = [
                ...all,
                ...since.filter((event) => !stored.has(`${event.session}:${String(event.seq)}`)),
            ];
            unsubscribe?.();
            unsubscribe = logger.onLog((event) => {
                events.push(event);
                showCount(events);
            });
            showCount(events);
        }, (error) => {
            count.textContent = `Couldn't read the log: ${String(error)}`;
        });
    };
    const close = () => {
        if (panel.hidden)
            return;
        panel.hidden = true;
        unsubscribe?.();
        unsubscribe = undefined;
        options.onClose?.();
    };
    closeButton.addEventListener('click', close);
    // Not while it's open: a quick run of taps on its own buttons mustn't count.
    const stop = watchCorners(options.root, options.gesture, () => {
        if (panel.hidden)
            open('gesture');
    });
    options.root.append(panel);
    return {
        panel,
        get isOpen() {
            return !panel.hidden;
        },
        open,
        close,
        send,
        destroy: () => {
            stop();
            unsubscribe?.();
            panel.remove();
        },
    };
}
