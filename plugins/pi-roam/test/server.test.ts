import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BACKGROUND_CONTEXT as context, until } from '@earendil-works/pi-roam/v1';
import { type KindServer, kindServer, within } from '@earendil-works/pi-roam/v1/testing';
import { Label } from '../contract.ts';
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
