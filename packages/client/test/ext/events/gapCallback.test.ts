import { describe, expect, it } from 'vitest';
import { connectEvents, descriptor, listing, occurrence, script } from './scripted';

describe('public Events polling onGap callback', () => {
    for (const kind of ['normal', 'sync-throw', 'async-throw'] as const) {
        it(kind, async () => {
            const { client, events } = await connectEvents({
                'events/list': listing(descriptor('tick')),
                'events/poll': script({ events: [occurrence('e1')], cursor: 'c5', truncated: true, nextPollMs: 60_000 })
            });
            const failure = new Error('synthetic gap callback failure');
            const errors: Error[] = [];
            const cursors: Array<string | null> = [];
            client.onerror = error => errors.push(error);
            const sub = await events.subscribe({
                name: 'tick',
                delivery: 'poll',
                cursor: 'c0',
                onGap:
                    kind === 'async-throw'
                        ? async cursor => {
                              cursors.push(cursor);
                              throw failure;
                          }
                        : cursor => {
                              cursors.push(cursor);
                              if (kind === 'sync-throw') throw failure;
                          }
            });
            try {
                const iterator = sub[Symbol.asyncIterator]();
                expect((await iterator.next()).value).toMatchObject({ eventId: 'e1' });
                await new Promise<void>(resolve => setImmediate(resolve));
                expect(cursors).toEqual(['c5']);
                expect(errors).toEqual(kind === 'normal' ? [] : [failure]);
            } finally {
                await sub.cancel();
                await client.close();
            }
        });
    }
});

it('a pending async gap callback does not delay event delivery', async () => {
    const { client, events } = await connectEvents({
        'events/list': listing(descriptor('tick')),
        'events/poll': script({ events: [occurrence('e1')], cursor: 'c5', truncated: true, nextPollMs: 60_000 })
    });
    let finish!: () => void;
    const callback = new Promise<void>(resolve => {
        finish = resolve;
    });
    let finished = false;
    const sub = await events.subscribe({
        name: 'tick',
        delivery: 'poll',
        cursor: 'c0',
        onGap: async () => {
            await callback;
            finished = true;
        }
    });
    try {
        expect((await sub[Symbol.asyncIterator]().next()).value).toMatchObject({ eventId: 'e1' });
        expect(finished).toBe(false);
        finish();
        await callback;
        expect(finished).toBe(true);
    } finally {
        finish();
        await sub.cancel();
        await client.close();
    }
});
