import { it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { BACKGROUND_CONTEXT as ctx } from '@earendil-works/pi-roam/v1';
import { TEST_MODEL_PROVIDER, testHarness, testServer } from '@earendil-works/pi-roam/v1/testing';
import { fauxAssistantMessage, fauxText, fauxToolCall } from '@earendil-works/pi-roam/v1/worker';
const root = fileURLToPath(new URL('../', import.meta.url));
it('chat makes, edits, reads and preflights a batch and creates a QR', async (t) => {
  const server = await testServer({ plugins: [root, TEST_MODEL_PROVIDER] }, ctx);
  t.after(() => server.close(ctx));
  const chat = await testHarness(server, { plugins: [root] }, ctx);
  try {
    const code = `const {label,revision}=await tools.carny__labels__label__make({name:'Boxes',template:'Numbered boxes',csv:'id\\n01\\n02'});
 await tools.carny__labels__label__edit({label,revision,changes:[{target:'subtitle',text:'Storage'}]});
 const read=await tools.carny__labels__label__read({label});
 await tools.carny__labels__label__queue({label,revision:read.revision,queued:true});
 const qr=await tools.carny__labels__label__code({name:'QR',format:'QR',value:'Storage'});
 return {qr:qr.revision,subtitle:JSON.parse(read.design).doc.items[2].text,...await tools.carny__labels__label__preflight({label})};`;
    chat.respond([
      fauxAssistantMessage([fauxToolCall('codemode', { code })], { stopReason: 'toolUse' }),
      fauxAssistantMessage([fauxText('Prepared.')]),
    ]);
    await chat.ask('Make labels.', ctx);
    const result = chat.results()[0]!.text;
    assert.match(result, /Storage/);
    const parsed = JSON.parse(result.slice(result.indexOf('{')));
    assert.equal(parsed.queued, true);
    assert.deepEqual([parsed.count, parsed.revision, parsed.qr], [2, 2, 1]);
  } finally {
    await chat.close(ctx);
  }
});
