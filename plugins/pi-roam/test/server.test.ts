import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BACKGROUND_CONTEXT as context, until } from '@earendil-works/pi-roam/v1';
import { type KindServer, kindServer, within } from '@earendil-works/pi-roam/v1/testing';
import { Label, Personal, Manager } from '../contract.ts';
import { labelsPlugin } from '../plugin.ts';
import { design, serialize } from '../generated/core/index.ts';
import server from '../server.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

let k: KindServer<typeof Label>;
beforeEach(async () => {
  k = await kindServer({ name: labelsPlugin.name, root: ROOT, server }, Label, context);
});
afterEach(() => k.close());

it('checks revisions atomically, rejects invalid input and keeps viewers read-only', async () => {
  const ann = await k.person('Ann');
  const label = await k.thingIn(k.pi);
  const grant = { kind: 'person' as const, person: ann.person };
  await k.role(k.pi, label, grant, 'editor');
  await k.holding(ann, k.pi, label, async (ref, ctx) => {
    const source = serialize(design());
    assert.equal(await ref.save!({ source, revision: 0 }, ctx), 1);
    await assert.rejects(ref.save!({ source, revision: 0 }, ctx));
    await assert.rejects(ref.save!({ source: '{}', revision: 1 }, ctx));
    await ref.queue!({ revision: 1, queued: true }, ctx);
    await until(ref.snapshot!, (s) => s.queued === true, within('queued', ctx));
    await ref.save!({ source, revision: 1 }, ctx);
    await assert.rejects(ref.queue!({ revision: 1, queued: true }, ctx));
    await until(ref.snapshot!, (s) => s.revision === 2 && !s.queued, within('saved', ctx));
  });
  await k.role(k.pi, label, grant, 'viewer');
  await k.holding(ann, k.pi, label, async (ref, ctx) => {
    assert.equal(ref.save, undefined);
    assert.equal(ref.queue, undefined);
    assert.equal(ref.proof, undefined);
    await until(ref.snapshot!, (s) => s.revision === 2, within('persisted', ctx));
  });
});

it('isolates personal labels by authenticated person, rejects stale deletion and leaves native labels untouched', async () => {
  const ann = await k.person('Ann'),
    bob = await k.person('Bob');
  const label = await k.thingIn(k.pi);
  const source = serialize(design({ title: 'Not shared' }));
  const id = await k.holding(ann, k.pi, label, async (ref, ctx) => {
    const shelf = await ctx.get(Personal, { id: '' });
    const id = await shelf.create!({ name: 'Secret', folder: 'Tools', source }, ctx);
    await until(shelf.list!, (rows) => rows.length === 1, within('created', ctx));
    assert.equal(shelf.list!.value[0]?.name, 'Secret');
    assert.equal(ref.snapshot!.value.revision, 0);
    return id;
  });
  await k.holding(bob, k.pi, label, async (_, ctx) => {
    const foreign = await ctx.get(Personal, { id });
    assert.deepEqual(foreign.current!.value, []);
    assert.deepEqual(foreign.list!.value, []);
    await assert.rejects(foreign.remove!({ revision: 1 }, ctx));
    await assert.rejects(foreign.save!({ revision: 1, source }, ctx));
  });
  await k.holding(ann, k.pi, label, async (_, ctx) => {
    const mine = await ctx.get(Personal, { id });
    assert.equal(mine.current!.value[0]?.source, source);
    await mine.organize!({ name: 'Renamed', folder: 'Lab', revision: 1 }, ctx);
    await assert.rejects(mine.remove!({ revision: 1 }, ctx));
    await mine.remove!({ revision: 2 }, ctx);
    await until(mine.list!, (rows) => !rows.length, within('removed', ctx));
    await assert.rejects(mine.save!({ revision: 2, source }, ctx));
  });
});
it('copies native artwork into the library and back without linking revisions', async () => {
  const ann = await k.person('Ann');
  const source = serialize(design({ title: 'Original' }));
  const original = await k.thingIn(k.pi, 'Original', { source });
  const copy = await k.holding(ann, k.pi, original, async (ref, ctx) => {
    const shelf = await ctx.get(Personal, { id: '' });
    const id = await shelf.create!(
      { name: 'Mine', folder: '', source: ref.snapshot!.value.source },
      ctx,
    );
    const mine = await ctx.get(Personal, { id });
    const edited = serialize(design({ title: 'Independent' }));
    await mine.save!({ source: edited, revision: 1 }, ctx);
    await until(mine.current!, (rows) => rows[0]?.revision === 2, within('edited', ctx));
    assert.equal(ref.snapshot!.value.source, source);
    return mine.current!.value[0]!.source;
  });
  const shared = await k.thingIn(k.pi, 'Shared', { source: copy });
  await k.holding(ann, k.pi, shared, async (ref) => {
    assert.equal(ref.snapshot!.value.source, copy);
    assert.equal(ref.snapshot!.value.revision, 1);
  });
});

it('allows just one manager at a place and removing it does not affect its labels', async () => {
  const principal = await k.person('Manager owner');
  const by = { kind: 'person' as const, person: principal.person };
  const label = await k.thingIn(k.pi, 'Keep', { source: serialize(design()) });
  const make = () =>
    k.things.make(
      { kind: Manager.name, name: 'Carny Labels', input: {}, workspace: k.pi, by },
      context,
    );
  const id = await make();
  await assert.rejects(make());
  await k.things.remove({ thing: id, workspace: k.pi }, context);
  await k.holding(principal, k.pi, label, async (ref) =>
    assert.equal(ref.snapshot!.value.revision, 1),
  );
  await make();
});
