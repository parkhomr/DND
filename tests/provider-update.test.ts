import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OpenAIProvider } from '../server/ai';
import { createCampaign } from '../server/rules';
import { oneStep } from '../server/demo-plans';
function game() {
  return createCampaign({
    name: 'Искра',
    ancestry: 'Человек',
    classId: 'mage',
    background: 'Учёный',
    portrait: 2,
    focus: 'int',
  });
}
function output(value: unknown, usage = { input_tokens: 40, output_tokens: 12 }) {
  return new Response(
    JSON.stringify({
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
      usage,
    }),
    { status: 200 },
  );
}
test('AI configuration is not labelled connected until an actual valid response', async () => {
  const original = globalThis.fetch;
  try {
    const provider = new OpenAIProvider('test-key', 'configured');
    assert.equal(provider.status.state, 'configured');
    globalThis.fetch = async () => output({ ok: true });
    await provider.health();
    assert.equal(provider.status.state, 'connected');
    assert.equal(provider.usageFor('_health').calls, 1);
    assert.equal(provider.usageFor('_health').inputTokens, 40);
  } finally {
    globalThis.fetch = original;
  }
});
test('AI health errors and schema errors report unavailable without revealing a key', async () => {
  const original = globalThis.fetch;
  try {
    const provider = new OpenAIProvider('never-leak-this-key', 'configured');
    globalThis.fetch = async () => new Response('', { status: 401 });
    await provider.health();
    assert.equal(provider.status.state, 'unavailable');
    assert.equal(provider.status.lastError, 'AI_PROVIDER_401');
    assert.equal(JSON.stringify(provider.status).includes('never-leak'), false);
    globalThis.fetch = async () => output({ ok: false });
    await provider.health();
    assert.equal(provider.status.state, 'unavailable');
    globalThis.fetch = async () => output({ kind: 'write_sql', target: 'all', detail: '' });
    await assert.rejects(() => provider.interpret('неважно', game()));
    assert.equal(provider.status.lastError, 'AI_SCHEMA');
  } finally {
    globalThis.fetch = original;
  }
});
test('OpenAI proposes a multi-step causal plan using the exact shared validated primitive contract', async () => {
  const original = globalThis.fetch;
  const c = game();
  c.world.location = 'barracks';
  const plan = {
    title: 'Нанять и подготовиться',
    steps: [
      {
        label: 'Заключить договор',
        primitives: [{ type: 'recruit' as const, target: 'jasen', operation: 'hire' as const }],
      },
      {
        label: 'Приготовить засаду',
        primitives: [
          { type: 'check' as const, skill: 'craft' as const, target: 'hero' },
          {
            type: 'condition' as const,
            target: 'hero',
            condition: 'prepared' as const,
            operation: 'apply' as const,
          },
        ],
      },
    ],
  };
  let sent = '';
  try {
    globalThis.fetch = async (_url, init) => {
      sent = String(init?.body);
      return output({ supported: true, reason: '', alternatives: [], plan });
    };
    const provider = new OpenAIProvider('test-key', 'configured');
    const result = await provider.plan('Нанять Ясеня, потом приготовить ловушку', c);
    assert.deepEqual(result, plan);
    assert.ok(sent.includes('player_plan'));
    assert.equal(sent.includes(c.world.living!.npcs.mara.secret), false);
    assert.equal(provider.usageFor(c.id).outputTokens, 12);
  } finally {
    globalThis.fetch = original;
  }
});
test('unsupported intentions return an explicit constraint and alternatives, not an unrelated check', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      output({
        supported: false,
        reason: 'Системы мореплавания пока нет.',
        alternatives: ['Нанять проводника', 'Исследовать дорогу'],
        plan: null,
      });
    const provider = new OpenAIProvider('test-key', 'configured');
    const result = await provider.plan('Построить океанский флот', game());
    assert.ok(result && 'constraint' in result);
    assert.equal(result.alternatives.length, 2);
  } finally {
    globalThis.fetch = original;
  }
});
test('retry is bounded and usage only counts returned token reports', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async () => {
      calls++;
      return calls === 1
        ? new Response('', { status: 503 })
        : output({ kind: 'look', target: '', detail: '' });
    };
    const provider = new OpenAIProvider('test-key', 'configured');
    const c = game();
    await provider.interpret('осмотреться', c);
    assert.equal(calls, 2);
    assert.equal(provider.usageFor(c.id).calls, 2);
    assert.equal(provider.usageFor(c.id).inputTokens, 40);
    calls = 0;
    globalThis.fetch = async () => {
      calls++;
      return new Response('', { status: 429 });
    };
    await assert.rejects(() => provider.interpret('ещё', c));
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = original;
  }
});
test('cost accounting uses configured rates and never invents prices', async () => {
  const original = globalThis.fetch,
    oldI = process.env.AI_INPUT_USD_PER_MILLION,
    oldO = process.env.AI_OUTPUT_USD_PER_MILLION;
  try {
    process.env.AI_INPUT_USD_PER_MILLION = '1';
    process.env.AI_OUTPUT_USD_PER_MILLION = '2';
    globalThis.fetch = async () =>
      output({ kind: 'look', target: '', detail: '' }, { input_tokens: 100, output_tokens: 50 });
    const provider = new OpenAIProvider('test-key', 'configured'),
      c = game();
    await provider.interpret('осмотреться', c);
    assert.equal(provider.usageFor(c.id).estimatedUsd, 0.0002);
  } finally {
    globalThis.fetch = original;
    if (oldI === undefined) delete process.env.AI_INPUT_USD_PER_MILLION;
    else process.env.AI_INPUT_USD_PER_MILLION = oldI;
    if (oldO === undefined) delete process.env.AI_OUTPUT_USD_PER_MILLION;
    else process.env.AI_OUTPUT_USD_PER_MILLION = oldO;
  }
});

test('timeouts fail safely without retrying and health usage can be scoped per session', async () => {
  const original = globalThis.fetch;
  try {
    const provider = new OpenAIProvider('test-key', 'configured');
    let calls = 0;
    globalThis.fetch = async (_url, init) => {
      calls++;
      assert.ok(init?.signal);
      throw new DOMException('deadline', 'TimeoutError');
    };
    await provider.health('health:owner-a');
    assert.equal(calls, 1);
    assert.equal(provider.status.lastError, 'AI_TIMEOUT');
    assert.equal(provider.usageFor('health:owner-a').calls, 1);
    assert.equal(provider.usageFor('health:owner-b').calls, 0);
    assert.equal(provider.usageFor('_health').calls, 0);
  } finally {
    globalThis.fetch = original;
  }
});
