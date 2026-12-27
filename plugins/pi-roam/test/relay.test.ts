import { it } from 'node:test';
import assert from 'node:assert/strict';
import { LivePrinters } from '../relay.ts';
const owner = { person: 'ann', label: 'a' },
  editor = { person: 'bob', label: 'a' },
  agent = { person: '', label: 'a' };
const station = { id: '', color: 'pink', device: 'P21', name: 'Desk', mode: 'review', ready: true };
const ticket = {
  device: 'P21',
  color: 'pink',
  copies: 1,
  density: 10,
  bitmaps: ['A'.repeat(4544)],
};
const secret = 'x'.repeat(36);
it('enforces access, stock, exact bitmap bounds and single claims, then expires uncertain jobs', () => {
  const relay = new LivePrinters();
  const id = relay.handle(owner, { op: 'start', station, secret }, 0).stations![0]!.id;
  const submit = { op: 'submit', id, ticket };
  assert.ok(relay.handle(agent, submit, 0).error);
  assert.ok(relay.handle({ ...editor, label: 'other' }, submit, 0).error);
  assert.ok(relay.handle(editor, { ...submit, ticket: { ...ticket, color: 'white' } }, 0).error);
  assert.ok(
    relay.handle(editor, { ...submit, ticket: { ...ticket, bitmaps: ['PRINT 1'] } }, 0).error,
  );
  const job = relay.handle(editor, submit, 0).job!;
  assert.ok(job);
  assert.ok(relay.handle(editor, submit, 0).error);
  const claim = { op: 'claim', job, id, secret };
  assert.ok(relay.handle(editor, claim, 0).error);
  assert.ok(relay.handle(owner, { ...claim, secret: '' }, 0).error);
  assert.equal(relay.handle(owner, claim, 0).state, 'sending');
  assert.ok(relay.handle(owner, claim, 0).error);
  assert.equal(relay.handle(editor, { op: 'track', job }, 46000).state, 'uncertain');
  assert.deepEqual(relay.handle(owner, { op: 'list' }, 46000).stations, []);
});
it('private sharing limits discovery and cancellation prevents a late approval', () => {
  const relay = new LivePrinters();
  const id = relay.handle(owner, { op: 'start', station: { ...station, mode: 'mine' }, secret })
    .stations![0]!.id;
  assert.deepEqual(relay.handle(editor, { op: 'list' }).stations, []);
  const job = relay.handle(owner, { op: 'submit', id, ticket }).job!;
  assert.equal(relay.handle(owner, { op: 'cancel', job }).state, 'cancelled');
  assert.ok(relay.handle(owner, { op: 'claim', job, id, secret }).error);
});
