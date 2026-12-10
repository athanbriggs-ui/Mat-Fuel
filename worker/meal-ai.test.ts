import { describe, expect, it, vi } from 'vitest';
import worker, { buildPrompt, cleanAnswer, cleanEstimate, cleanPantry, estimatePrompt, memoryStore, pantryPrompt, readEstimate, readPantry, readLink, readRequest, readSync, readTeamSched, usdaFood, offFood } from './meal-ai.js';

const body = (o: object = {}) => ({
  code: 'MATS',
  profile: { favorites: ['Chicken', 'Rice'], avoid: 'peanuts', taste: 'savory', goals: ['Make weight for my class'], goalNote: '' },
  day: { id: 't3', title: '3 days before weigh-in' },
  slots: [{ id: 'din', label: 'Dinner', time: 'Evening', phase: 'after', target: { P: 28, C: 27, F: 12 }, count: 3, skip: ['Chicken & peeled potato'] }],
  ...o,
});
const env = { GEMINI_KEY: 'test-key', TEAM_CODE: 'mats', ALLOWED_ORIGINS: 'https://team.example' };
const post = (path: string, b: object, origin = 'https://team.example') =>
  new Request(`https://w.example${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(b) });

const opt = (name: string, P: number, C: number, F: number, extra: object = {}) =>
  ({ name, why: 'Lean protein and a little rice.', taste: 'savory', items: [{ amount: '1 serving', food: name, protein_g: P, carbs_g: C, fat_g: F }], ...extra });
const gemini = (answer: object, status = 200) => vi.fn(async () => new Response(JSON.stringify(
  status === 200 ? { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] } : { error: { message: 'nope' } }), { status }));

describe('request checks', () => {
  it('trims and caps what the phone sends', () => {
    const r = readRequest(body({ profile: { favorites: Array(40).fill('x'.repeat(99)), taste: 'weird' } }));
    expect(r.profile.favorites).toHaveLength(20);
    expect(r.profile.favorites[0]).toHaveLength(40);
    expect(r.profile.taste).toBe('both');
  });
  it('a match day with an after-school weigh-in keeps breakfast and lunch, low-fiber', () => {
    const p = buildPrompt(readRequest(body({ day: { id: 'dual', title: 'Match day, weigh-in after school' } })));
    expect(p).toMatch(/after-school weigh-in/);
    expect(p).toMatch(/never skipped/);
  });
  it('salt stays normal unless the athlete opted into the guide\'s salt cut, and only 2 days and 1 day out', () => {
    expect(buildPrompt(readRequest(body({ day: { id: 't1', title: 'Day before' } })))).toMatch(/Normal salt, normal water/);
    const p = buildPrompt(readRequest(body({ day: { id: 't1', title: 'Day before', saltCut: 50 } })));
    expect(p).toMatch(/LOWER SODIUM.*50% less.*under about 1150 mg/);
    expect(p).toMatch(/Water stays at the normal amount/);
    expect(p).not.toMatch(/Normal salt/);
    expect(buildPrompt(readRequest(body({ day: { id: 't3', title: '3 days out', saltCut: 50 } })))).not.toMatch(/LOWER SODIUM/);
    expect(buildPrompt(readRequest(body({ day: { id: 't1', title: 'Day before', saltCut: 90 } })))).not.toMatch(/LOWER SODIUM/);
  });
  it('refuses a request with no meals', () => expect(readRequest(body({ slots: [] })).error).toBeTruthy());
  it('the prompt carries the safety and low-fiber rules', () => {
    const p = buildPrompt(readRequest(body()));
    expect(p).toMatch(/LOW-FIBER/);
    expect(p).toMatch(/Never use \(allergies \/ won't eat\): peanuts/);
    expect(p).toMatch(/Target 28 g protein, 27 g carbs, 12 g fat/);
    expect(p).toMatch(/Different from: Chicken & peeled potato/);
  });
});

describe('answer checks', () => {
  const req = readRequest(body());
  it('keeps options near the target and drops the rest', () => {
    const out = cleanAnswer({ meals: [{ meal: 'din', options: [
      opt('Chicken and rice', 30, 27, 12),
      opt('Way too big', 80, 120, 40),
      opt('Sauna sweat plate', 28, 27, 12),
      { name: 'Broken', why: 'x', items: [{ food: 'rice', amount: '1 cup', protein_g: -5, carbs_g: 45, fat_g: 0 }] },
    ] }] }, req);
    expect(out.din.map(o => o.name)).toEqual(['Chicken and rice']);
    expect(out.din[0].lines).toEqual(['1 serving Chicken and rice']);
  });
  it('between matches: no protein', () => {
    const r = readRequest(body({ day: { id: 'match' }, slots: [{ id: 'mb', label: 'Between matches', time: '', target: { P: 1, C: 25, F: 0 }, count: 2 }] }));
    const out = cleanAnswer({ meals: [{ meal: 'mb', options: [opt('Banana', 1, 27, 0), opt('Turkey roll', 15, 15, 1)] }] }, r);
    expect(out.mb.map(o => o.name)).toEqual(['Banana']);
  });
  it('the days before weigh-in: no idea over the meal\'s share of the 5 g fiber day', () => {
    const r = readRequest(body({ slots: [{ ...body().slots[0], fiberMax: 1.2 }] }));
    expect(r.slots[0].fiberMax).toBe(1.2);
    expect(buildPrompt(r)).toMatch(/under 1\.2 g of fiber/);
    const out = cleanAnswer({ meals: [{ meal: 'din', options: [
      opt('Chicken and white rice', 30, 27, 12, { items: [{ amount: '1 serving', food: 'Chicken and white rice', protein_g: 30, carbs_g: 27, fat_g: 12, fiber_g: 0.5 }] }),
      opt('Chicken and beans', 30, 27, 12, { items: [{ amount: '1 serving', food: 'Chicken and beans', protein_g: 30, carbs_g: 27, fat_g: 12, fiber_g: 8 }] }),
    ] }] }, r);
    expect(out.din.map(o => o.name)).toEqual(['Chicken and white rice']);
  });
});

describe('server', () => {
  it('reports itself on GET', async () => {
    const r = await worker.fetch(new Request('https://w.example/'), env);
    expect(await r.json()).toMatchObject({ ok: true, needsCode: true, ready: true });
  });
  it('blocks other sites', async () => {
    const r = await worker.fetch(post('/check', { code: 'mats' }, 'https://evil.example'), env);
    expect(r.status).toBe(403);
  });
  it('wants the team code (any letter case)', async () => {
    expect((await worker.fetch(post('/check', { code: 'nope' }), env)).status).toBe(401);
    const ok = await worker.fetch(post('/check', { code: 'MATS' }), env);
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('https://team.example');
  });
  it('answers preflight', async () => {
    const r = await worker.fetch(new Request('https://w.example/options', { method: 'OPTIONS', headers: { Origin: 'https://team.example' } }), env);
    expect(r.status).toBe(204);
  });
  it('asks Gemini with the key in a header and returns clean options', async () => {
    const f = gemini({ meals: [{ meal: 'din', options: [opt('Chicken and rice', 30, 27, 12), opt('Fish and potato', 27, 28, 11)] }] });
    const r = await worker.fetch(post('/options', body()), env, undefined, f);
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.meals.din).toHaveLength(2);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    expect(url).not.toContain('test-key');
  });
  it('passes on rate limits as 429', async () => {
    const r = await worker.fetch(post('/options', body()), env, undefined, gemini({}, 429));
    expect(r.status).toBe(429);
  });
  it('says when it has no key yet', async () => {
    const r = await worker.fetch(post('/options', body()), { TEAM_CODE: 'mats' });
    expect(r.status).toBe(503);
  });
  it('the local dev server path /ai/* works too', async () => {
    const r = await worker.fetch(new Request('http://localhost/ai/check', { method: 'POST', body: JSON.stringify({ code: 'mats' }) }), env);
    expect(r.status).toBe(200);
  });
});

describe('meal estimate', () => {
  it('needs some text', () => {
    expect(readEstimate({ text: '   ' }).error).toBeTruthy();
    expect(readEstimate({ text: '6 oz chicken', name: 'x'.repeat(200) }).name).toHaveLength(70);
  });
  it('the prompt carries the typed meal and reference values', () => {
    const p = estimatePrompt({ text: '6 oz chicken\n1 cup rice', name: 'Bowl' });
    expect(p).toContain('6 oz chicken\n1 cup rice');
    expect(p).toContain('"Bowl"');
    expect(p).toMatch(/chicken/i);
  });
  it('adds up the items and drops broken ones', () => {
    const m = cleanEstimate({ name: 'Chicken bowl', items: [
      { food: 'chicken breast', amount: '6 oz', protein_g: 52, carbs_g: 0, fat_g: 6 },
      { food: 'white rice', amount: '1 cup', protein_g: 4, carbs_g: 45, fat_g: 0.4 },
      { food: 'mystery', amount: '1', protein_g: -3, carbs_g: 1, fat_g: 1 },
    ] }, 'x');
    expect(m).toMatchObject({ name: 'Chicken bowl', lines: ['6 oz chicken breast', '1 cup white rice'], P: 56, C: 45, F: 6.4, fiber: 0, Na: 0 });
    expect(m!.detail).toHaveLength(2);
  });
  it('adds up the total weight when Gemini gives grams', () => {
    const m = cleanEstimate({ name: 'Bowl', items: [
      { food: 'chicken breast', amount: '170 g (6 oz)', grams: 170, protein_g: 52, carbs_g: 0, fat_g: 6 },
      { food: 'white rice', amount: '158 g (5.6 oz)', grams: 158, protein_g: 4, carbs_g: 45, fat_g: 0.4 },
    ] }, 'x');
    expect(m).toMatchObject({ lines: ['170 g (6 oz) chicken breast', '158 g (5.6 oz) white rice'], grams: 328 });
  });
  it('asks for weights, not cups', () => {
    expect(estimatePrompt({ text: 'rice', name: '' })).not.toMatch(/\bcups?\b/);
  });
  it('refuses nothing, nonsense and unsafe answers', () => {
    expect(cleanEstimate({ items: [] }, 'x')).toBeNull();
    expect(cleanEstimate({ name: 'Laxative tea', items: [{ food: 'tea', amount: '1 cup', protein_g: 0, carbs_g: 1, fat_g: 0 }] }, 'x')).toBeNull();
  });
  it('POST /estimate returns one meal', async () => {
    const f = gemini({ name: 'Eggs and toast', items: [{ food: 'eggs', amount: '2 large', protein_g: 12, carbs_g: 1, fat_g: 10 }, { food: 'toast', amount: '1 slice', protein_g: 4, carbs_g: 14, fat_g: 1 }] });
    const r = await worker.fetch(post('/estimate', { code: 'mats', text: '2 eggs, 1 toast' }), env, undefined, f);
    expect(r.status).toBe(200);
    expect((await r.json()).meal).toMatchObject({ name: 'Eggs and toast', P: 16, C: 15, F: 11 });
  });
  it('POST /estimate says when Gemini could not count it', async () => {
    const r = await worker.fetch(post('/estimate', { code: 'mats', text: 'stuff' }), env, undefined, gemini({ items: [] }));
    expect(r.status).toBe(422);
  });
});

describe('coach view: sharing logs', () => {
  const id = 'a1'.repeat(12);
  const team = () => ({ TEAM_CODE: 'mats', COACH_CODE: 'coach-only', ALLOWED_ORIGINS: 'https://team.example', STORE: memoryStore() });
  const log = { weight: 130, goalWeight: 125, weights: { '2026-12-04': 130 }, days: [] };

  it('a wrestler sends a log with the team code; the coach reads it with the coach code', async () => {
    const e = team();
    let r = await worker.fetch(post('/sync', { code: 'MATS', id, name: '  Sam  ', data: log }), e);
    expect(r.status).toBe(200);
    r = await worker.fetch(post('/coach', { coach: 'COACH-ONLY' }), e);
    const j = await r.json();
    expect(j.rows).toHaveLength(1);
    expect(j.rows[0]).toMatchObject({ id, name: 'Sam', data: log });
  });
  it('sending again replaces the log; it doesn\'t add a second one', async () => {
    const e = team();
    await worker.fetch(post('/sync', { code: 'mats', id, name: 'Sam', data: log }), e);
    await worker.fetch(post('/sync', { code: 'mats', id, name: 'Sam R', data: { ...log, weight: 129 } }), e);
    const j = await (await worker.fetch(post('/coach', { coach: 'coach-only' }), e)).json();
    expect(j.rows).toHaveLength(1);
    expect(j.rows[0].name).toBe('Sam R');
    expect(j.rows[0].data.weight).toBe(129);
  });
  it('the team code can\'t open the coach view, and a wrong coach code is refused', async () => {
    const e = team();
    expect((await worker.fetch(post('/coach', { coach: 'mats', code: 'mats' }), e)).status).toBe(401);
    expect((await worker.fetch(post('/coach', { coach: 'nope' }), e)).status).toBe(401);
  });
  it('refuses a coach code that is the same as the team code', async () => {
    const r = await worker.fetch(post('/coach', { coach: 'mats' }), { ...team(), COACH_CODE: 'MATS' });
    expect(r.status).toBe(503);
  });
  it('without a coach code or a database it says what\'s missing', async () => {
    const { COACH_CODE: _c, ...noCoach } = team();
    expect((await worker.fetch(post('/coach', { coach: 'x' }), noCoach)).status).toBe(503);
    const { STORE: _s, ...noDb } = team();
    const r = await worker.fetch(post('/sync', { code: 'mats', id, name: 'Sam', data: log }), noDb);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/isn’t set up/);
  });
  it('sending needs the team code, a device id and a name', async () => {
    const e = team();
    expect((await worker.fetch(post('/sync', { code: 'x', id, name: 'Sam', data: log }), e)).status).toBe(401);
    expect((await worker.fetch(post('/sync', { code: 'mats', id: 'abc', name: 'Sam', data: log }), e)).status).toBe(400);
    expect((await worker.fetch(post('/sync', { code: 'mats', id, name: ' ', data: log }), e)).status).toBe(400);
    expect((await worker.fetch(post('/sync', { code: 'mats', id, name: 'Sam', data: [1] }), e)).status).toBe(400);
    expect((await worker.fetch(post('/sync', { code: 'mats', id, name: 'Sam', data: { big: 'x'.repeat(70000) } }), e)).status).toBe(413);
    expect(readSync({ id, name: 'Sam', data: log }, '{}')).toMatchObject({ id, name: 'Sam' });
  });
  it('turning sharing off deletes the log; the coach can remove one too', async () => {
    const e = team();
    const other = 'b2'.repeat(12);
    await worker.fetch(post('/sync', { code: 'mats', id, name: 'Sam', data: log }), e);
    await worker.fetch(post('/sync', { code: 'mats', id: other, name: 'Alex', data: log }), e);
    expect((await worker.fetch(post('/forget', { code: 'mats', id }), e)).status).toBe(200);
    let j = await (await worker.fetch(post('/coach', { coach: 'coach-only' }), e)).json();
    expect(j.rows.map((x: { name: string }) => x.name)).toEqual(['Alex']);
    await worker.fetch(post('/coach/remove', { coach: 'coach-only', id: other }), e);
    j = await (await worker.fetch(post('/coach', { coach: 'coach-only' }), e)).json();
    expect(j.rows).toEqual([]);
  });
  it('sharing works without a Gemini key; AI meal ideas still need one', async () => {
    const e = team();
    expect((await worker.fetch(post('/check', { code: 'mats' }), e)).status).toBe(200);
    expect(await (await worker.fetch(post('/check', { code: 'mats' }), e)).json()).toMatchObject({ sharing: true, ready: false });
    expect((await worker.fetch(post('/options', body()), e)).status).toBe(503);
  });
  it('GET / says what the server can do', async () => {
    const j = await (await worker.fetch(new Request('https://w.example/'), team())).json();
    expect(j).toMatchObject({ sharing: true, coach: true, ready: false });
  });
});

describe('pantry', () => {
  const pantry = { only: true, items: [{ name: 'Chicken breast' }, { name: 'Jasmine rice', serving: '1/4 cup dry (45 g)', P: 3, C: 36, F: 0 }, { name: 'Bananas' }] };
  const item = (food: string, P: number, C: number, F: number, pantry_item?: string) => ({ amount: '1 serving', food, protein_g: P, carbs_g: C, fat_g: F, ...(pantry_item ? { pantry_item } : {}) });
  const withItems = (name: string, items: object[]) => ({ name, why: 'From what you have.', taste: 'savory', items });

  it('pantry only: the prompt lists the pantry, its label numbers and the rule', () => {
    const p = buildPrompt(readRequest(body({ pantry })));
    expect(p).toMatch(/PANTRY ONLY/);
    expect(p).toMatch(/- Jasmine rice \(label, per 1\/4 cup dry \(45 g\): 3 g protein, 36 g carbs, 0 g fat\)/);
    expect(p).toMatch(/- Chicken breast/);
  });
  it('without pantry only, the pantry is a preference', () => {
    const p = buildPrompt(readRequest(body({ pantry: { ...pantry, only: false } })));
    expect(p).not.toMatch(/PANTRY ONLY/);
    expect(p).toMatch(/already has at home/);
    expect(buildPrompt(readRequest(body()))).not.toMatch(/pantry/i);
  });
  it('pantry only: drops options that use anything outside the pantry (basics are fine)', () => {
    const req = readRequest(body({ pantry }));
    const ok = withItems('Chicken and rice', [item('chicken breast', 26, 0, 3, 'chicken breast'), item('jasmine rice', 2, 27, 0, 'Jasmine Rice'), item('olive oil', 0, 0, 5, 'basic'), item('salt', 0, 0, 0, 'basic')]);
    const outside = withItems('Chicken and potato', [item('chicken breast', 26, 0, 3, 'Chicken breast'), item('potato', 2, 27, 0, 'Potatoes')]);
    const unnamed = withItems('Chicken and pasta', [item('chicken breast', 26, 0, 3, 'Chicken breast'), item('pasta', 2, 27, 0)]);
    const fakeBasic = withItems('Chicken and cheese', [item('chicken breast', 26, 0, 3, 'Chicken breast'), item('cheddar cheese', 2, 27, 0, 'basic')]);
    const out = cleanAnswer({ meals: [{ meal: 'din', options: [outside, unnamed, fakeBasic, ok] }] }, req);
    expect(out.din.map((o: { name: string }) => o.name)).toEqual(['Chicken and rice']);
    expect(out.din[0].pantry).toBe(true);
  });
  it('reads typed text and photos for the pantry, and refuses junk', () => {
    expect(readPantry({ text: 'eggs, rice' })).toEqual({ text: 'eggs, rice', images: [] });
    expect(readPantry({ images: [{ mime: 'image/jpeg', data: 'abc=' }] })).toMatchObject({ images: [{ mime: 'image/jpeg', data: 'abc=' }] });
    expect(readPantry({ images: [{ mime: 'image/gif', data: 'abc' }] })).toHaveProperty('error');
    expect(readPantry({ images: [{ mime: 'image/jpeg', data: '<script>' }] })).toHaveProperty('error');
    expect(readPantry({})).toHaveProperty('error');
    expect(pantryPrompt({ text: 'eggs', images: [1, 2] })).toMatch(/these photos[\s\S]*eggs/);
  });
  it('cleans Gemini\'s pantry list: no repeats, no non-food, known categories', () => {
    const items = cleanPantry({ items: [{ name: 'Eggs', category: 'protein', amount: '1 dozen' }, { name: 'eggs', category: 'protein' }, { name: 'Diet pills', category: 'other' }, { name: 'Salsa', category: 'sauce' }] });
    expect(items).toEqual([{ name: 'Eggs', category: 'protein', amount: '1 dozen' }, { name: 'Salsa', category: 'other' }]);
  });
  it('POST /pantry sends the photos to Gemini as inline images', async () => {
    const f = gemini({ items: [{ name: 'Greek yogurt', category: 'dairy' }] });
    const r = await worker.fetch(post('/pantry', { code: 'mats', text: 'and some bananas', images: [{ mime: 'image/jpeg', data: 'AAAA' }] }), env, undefined, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect((await r.json()).items).toEqual([{ name: 'Greek yogurt', category: 'dairy' }]);
    const sent = JSON.parse((f.mock.calls[0] as unknown[])[1] && ((f.mock.calls[0] as unknown[])[1] as { body: string }).body);
    expect(sent.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
    expect(sent.contents[0].parts[1].text).toMatch(/bananas/);
  });
  it('POST /pantry needs the team code', async () => {
    expect((await worker.fetch(post('/pantry', { code: 'x', text: 'eggs' }), env)).status).toBe(401);
  });
});

describe('barcode lookup (USDA)', () => {
  const branded = {
    fdcId: 2345, description: 'LONG GRAIN ENRICHED RICE', gtinUpc: '078742351865', brandOwner: 'Walmart Inc.', brandName: 'GREAT VALUE',
    servingSize: 45, servingSizeUnit: 'g', householdServingFullText: '1/4 cup',
    foodNutrients: [{ nutrientId: 1003, value: 6.67 }, { nutrientId: 1005, value: 80 }, { nutrientId: 1004, value: 0 }, { nutrientId: 1008, value: 356 }],
  };
  const usda = (search: object[], detail: object | null = { labelNutrients: { protein: { value: 3 }, carbohydrates: { value: 36 }, fat: { value: 0 }, calories: { value: 160 } } }) =>
    vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/foods/search') ? { foods: search } : detail), { status: 200 }));

  it('a branded food: label numbers per serving', () => {
    expect(usdaFood(branded, { labelNutrients: { protein: { value: 3 }, carbohydrates: { value: 36 }, fat: { value: 0 }, calories: { value: 160 } } })).toEqual({
      name: 'Long Grain Enriched Rice', brand: 'Great Value', upc: '078742351865', fdcId: 2345, serving: '1/4 cup (45 g)',
      label: { P: 3, C: 36, F: 0, kcal: 160, grams: 45 },
    });
  });
  it('fiber and sodium from the label', () => {
    expect(usdaFood(branded, { labelNutrients: { protein: { value: 17 }, carbohydrates: { value: 6 }, fat: { value: 0 }, calories: { value: 90 }, fiber: { value: 0 }, sodium: { value: 60 } } }).label)
      .toEqual({ P: 17, C: 6, F: 0, kcal: 90, fiber: 0, Na: 60, grams: 45 });
  });
  it('without the label, works it out from the per-100 g values and the serving size', () => {
    expect(usdaFood(branded).label).toEqual({ P: 3, C: 36, F: 0, kcal: 160, grams: 45 });
  });
  it('POST /food finds the barcode (leading zeros don\'t matter), with no team code needed', async () => {
    const f = usda([{ ...branded, gtinUpc: '999' }, branded]);
    const r = await worker.fetch(post('/food', { upc: '0078742351865' }), { ...env, FDC_KEY: 'fdc-key' }, undefined, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect((await r.json()).food).toMatchObject({ name: 'Long Grain Enriched Rice', label: { P: 3 } });
    expect(String(f.mock.calls[0][0])).toMatch(/api_key=fdc-key/);
    expect(String(f.mock.calls[0][0])).toMatch(/dataType=Branded/);
  });
  it('POST /food: not found is a 404; a bad number is a 400; USDA busy is a 429', async () => {
    const none = usda([]);
    expect((await worker.fetch(post('/food', { upc: '012345678905' }), env, undefined, none as unknown as typeof fetch)).status).toBe(404);
    expect((await worker.fetch(post('/food', { upc: 'abc' }), env)).status).toBe(400);
    const busy = vi.fn(async () => new Response('{}', { status: 429 }));
    expect((await worker.fetch(post('/food', { upc: '036000291452' }), env, undefined, busy as unknown as typeof fetch)).status).toBe(429);
  });
});

describe('light on the scale before weigh-in', () => {
  const item = (food: string, grams: number, P: number, C: number, F: number) => ({ amount: `${grams} g`, food, grams, protein_g: P, carbs_g: C, fat_g: F });
  const heavy = { name: 'Yogurt bowl', why: 'Protein and carbs.', items: [item('Greek yogurt', 450, 20, 12, 0), item('berries', 300, 2, 30, 4)] };
  const light = { name: 'Turkey bagel', why: 'Dense carbs and protein.', items: [item('bagel', 105, 10, 50, 1.5), item('deli turkey', 114, 20, 2, 2), item('peanut butter', 8, 2, 1.5, 4)] };
  const slot = { id: 'lun', label: 'Lunch', time: 'Midday', phase: 'before', target: { P: 30, C: 55, F: 8 }, count: 3, skip: [] };
  it('the day before weigh-in: asks for light foods and drops heavy ones', () => {
    const req = readRequest(body({ day: { id: 't1', title: 'Day before weigh-in' }, slots: [slot] }));
    expect(buildPrompt(req)).toMatch(/LIGHT ON THE SCALE/);
    expect(buildPrompt(req)).toMatch(/Water is not limited/);
    expect(cleanAnswer({ meals: [{ meal: 'lun', options: [heavy, light] }] }, req).lun.map((o: { name: string }) => o.name)).toEqual(['Turkey bagel']);
  });
  it('after-school weigh-in: only breakfast and lunch are light', () => {
    const req = readRequest(body({ day: { id: 'dual', title: 'Match day' }, slots: [slot, { ...slot, id: 'mz', label: 'Dinner', phase: null }] }));
    const p = buildPrompt(req);
    expect(p.match(/LIGHT ON THE SCALE/g)).toHaveLength(1);
    expect(cleanAnswer({ meals: [{ meal: 'mz', options: [heavy] }] }, req).mz).toHaveLength(1);
  });
  it('a normal day keeps heavy meals', () => {
    const req = readRequest(body({ day: { id: 'practice', title: 'Practice day' }, slots: [slot] }));
    expect(buildPrompt(req)).not.toMatch(/LIGHT ON THE SCALE/);
    expect(cleanAnswer({ meals: [{ meal: 'lun', options: [heavy] }] }, req).lun).toHaveLength(1);
  });
});

describe('barcode lookup (Open Food Facts)', () => {
  const product = { code: '3017620422003', product_name: 'Nutella', brands: 'Ferrero,Nutella', serving_size: '15 g', serving_quantity: 15,
    nutriments: { proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, 'energy-kcal_100g': 539 } };
  it('per-100 g numbers are scaled to one serving', () => {
    expect(offFood(product, '3017620422003')).toEqual({ name: 'Nutella', brand: 'Ferrero', upc: '3017620422003', serving: '15 g', source: 'Open Food Facts',
      label: { P: 0.9, C: 8.6, F: 4.6, kcal: 81, grams: 15 } });
  });
  it('uses per-serving numbers when the label has them', () => {
    const f = offFood({ ...product, nutriments: { ...product.nutriments, proteins_serving: 1, carbohydrates_serving: 9, fat_serving: 5, 'energy-kcal_serving': 80 } }, 'x');
    expect(f.label).toEqual({ P: 1, C: 9, F: 5, kcal: 80, grams: 15 });
  });
  it('fiber and sodium (grams on Open Food Facts) come through in mg', () => {
    const f = offFood({ ...product, nutriments: { ...product.nutriments, fiber_100g: 3.4, sodium_100g: 0.04 } }, 'x');
    expect(f.label).toMatchObject({ fiber: 0.5, Na: 6, grams: 15 });
  });
  it('no serving size: per 100 g', () => {
    expect(offFood({ ...product, serving_size: '', serving_quantity: undefined }, 'x')).toMatchObject({ serving: '100 g', label: { P: 6.3 } });
  });
  const both = (usdaStatus: number) => vi.fn(async (url: string) => url.includes('openfoodfacts')
    ? new Response(JSON.stringify({ status: 1, product }), { status: 200 })
    : new Response(JSON.stringify({ foods: [] }), { status: usdaStatus }));
  it('POST /food: USDA doesn\'t have it, Open Food Facts does', async () => {
    const f = both(200);
    const r = await worker.fetch(post('/food', { upc: '3017620422003' }), env, undefined, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect((await r.json()).food).toMatchObject({ name: 'Nutella', source: 'Open Food Facts' });
    const off = f.mock.calls.find(c => String(c[0]).includes('openfoodfacts')) as unknown as [string, RequestInit];
    expect(off[0]).toMatch(/world\.openfoodfacts\.org\/api\/v2\/product\/3017620422003\.json/);
    expect(JSON.stringify(off[1].headers)).toContain('MatFuel/1.0');
  });
  it('POST /food: USDA down, Open Food Facts still answers', async () => {
    const r = await worker.fetch(post('/food', { upc: '3017620422010' }), env, undefined, both(500) as unknown as typeof fetch);
    expect(r.status).toBe(200);
  });
  it('POST /food: both down is a 502', async () => {
    const down = vi.fn(async () => new Response('{}', { status: 500 }));
    expect((await worker.fetch(post('/food', { upc: '3017620422027' }), env, undefined, down as unknown as typeof fetch)).status).toBe(502);
  });
});

describe('no team code (the default)', () => {
  const open = () => ({ GEMINI_KEY: 'test-key', COACH_CODE: 'coach-only', ALLOWED_ORIGINS: 'https://team.example', STORE: memoryStore() });
  const id = 'b2'.repeat(12);
  it('says no code is needed', async () => {
    const r = await worker.fetch(new Request('https://w.example/', { headers: { Origin: 'https://team.example' } }), open());
    expect(await r.json()).toMatchObject({ needsCode: false, ready: true });
  });
  it('wrestlers use AI ideas and sharing with no code at all', async () => {
    const e = open();
    expect((await worker.fetch(post('/check', {}), e)).status).toBe(200);
    const g = gemini({ meals: { din: [opt('Chicken & rice', 28, 27, 12)] } });
    expect((await worker.fetch(post('/options', { ...body(), code: '' }), e, { fetch: g } as never)).status).not.toBe(401);
    expect((await worker.fetch(post('/sync', { id, name: 'Sam', data: { weight: 130, goalWeight: 125, weights: {}, days: [] } }), e)).status).toBe(200);
  });
  it('the coach still needs the coach code', async () => {
    const e = open();
    expect((await worker.fetch(post('/coach', { code: 'nope' }), e)).status).toBe(401);
  });
});

describe('allowed sites', () => {
  it('a pasted page address still counts as its site', async () => {
    const e = { GEMINI_KEY: 'k', ALLOWED_ORIGINS: 'https://you.github.io/Mat-Fuel/' };
    const r = await worker.fetch(new Request('https://w.example/', { headers: { Origin: 'https://you.github.io' } }), e);
    expect(r.status).toBe(200);
    expect((await worker.fetch(new Request('https://w.example/', { headers: { Origin: 'https://evil.example' } }), e)).status).toBe(403);
  });
});

describe('food search by name (USDA, then Open Food Facts)', () => {
  const generic = {
    fdcId: 1, dataType: 'Survey (FNDDS)', description: 'BANANA, RAW',
    foodNutrients: [{ nutrientId: 1003, value: 1.09 }, { nutrientId: 1005, value: 22.8 }, { nutrientId: 1004, value: 0.33 }, { nutrientId: 1008, value: 89 }, { nutrientId: 1079, value: 2.6 }, { nutrientId: 1093, value: 1 }],
    foodMeasures: [{ disseminationText: '1 medium (7" to 7-7/8" long)', gramWeight: 118 }, { disseminationText: 'Quantity not specified', gramWeight: 118 }],
  };
  const brand = {
    fdcId: 2, dataType: 'Branded', description: 'BANANA CHIPS', brandName: 'SNACKCO', servingSize: 30, servingSizeUnit: 'g',
    foodNutrients: [{ nutrientId: 1003, value: 3.3 }, { nutrientId: 1005, value: 60 }, { nutrientId: 1004, value: 33 }, { nutrientId: 1008, value: 520 }],
  };
  const offProduct = { product_name: 'Banana bread', brands: 'Bakery', code: '123', serving_size: '1 slice (60 g)', serving_quantity: 60,
    nutriments: { proteins_100g: 5, carbohydrates_100g: 50, fat_100g: 10, 'energy-kcal_100g': 310 } };
  const fake = (usda: object[], usdaStatus = 200) => vi.fn(async (url: string) => url.includes('openfoodfacts')
    ? new Response(JSON.stringify({ products: [offProduct] }), { status: 200 })
    : new Response(JSON.stringify({ foods: usda }), { status: usdaStatus }));

  it('everyday foods come first, per 100 g with their measures; brands per serving', async () => {
    const f = fake([brand, generic]);
    const r = await worker.fetch(post('/search', { q: 'banana' }), env, undefined, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    const { foods } = await r.json();
    expect(foods[0]).toMatchObject({ name: 'Banana, raw', serving: '100 g', source: 'USDA', label: { P: 1.1, C: 22.8, F: 0.3, kcal: 89, fiber: 2.6, Na: 1, grams: 100 } });
    expect(foods[0].measures).toEqual([{ text: '1 medium (7" to 7-7/8" long)', grams: 118 }]);
    expect(foods[1]).toMatchObject({ name: 'Banana Chips', brand: 'Snackco', label: { P: 1, C: 18, F: 9.9, grams: 30 } });
    expect(foods.some((x: { name: string }) => x.name === 'Banana bread')).toBe(true);   // USDA had few: Open Food Facts too
    const usdaUrl = String(f.mock.calls[0][0]);
    expect(usdaUrl).toMatch(/foods\/search/);
    expect(decodeURIComponent(usdaUrl)).toMatch(/dataType=Survey \(FNDDS\),Foundation,SR Legacy,Branded/);
  });
  it('needs no team code, and needs at least 2 letters', async () => {
    expect((await worker.fetch(post('/search', { q: 'b' }), env)).status).toBe(400);
    const r = await worker.fetch(post('/search', { q: 'chicken breast', code: 'wrong' }), env, undefined, fake([generic]) as unknown as typeof fetch);
    expect(r.status).toBe(200);
  });
  it('USDA down: Open Food Facts alone; both down: a 502', async () => {
    const r = await worker.fetch(post('/search', { q: 'banana bread' }), env, undefined, fake([], 500) as unknown as typeof fetch);
    expect((await r.json()).foods[0]).toMatchObject({ name: 'Banana bread', source: 'Open Food Facts' });
    const down = vi.fn(async () => new Response('', { status: 500 }));
    expect((await worker.fetch(post('/search', { q: 'zzz nothing' }), env, undefined, down as unknown as typeof fetch)).status).toBe(502);
  });
});

describe('Munchmark link', () => {
  const CODE = 'ABCDEFGHJKMNPQRSTUVW';
  const box = () => ({ TEAM_CODE: 'mats', ALLOWED_ORIGINS: 'https://team.example', STORE: memoryStore() });
  const day = { foods: [{ id: 'e1', name: 'Eggs', meal: 'breakfast', min: 450, kcal: 210, P: 18, C: 2, F: 14, Na: 300 }], water: 24, weight: 131.4 };
  it('checks the code and cleans what Munchmark sends', () => {
    expect(readLink({ link: 'short', days: {} })).toEqual({ error: expect.any(String) });
    const r = readLink({ link: 'abcde-fghjk-mnpqr-stuvw', days: { '2026-12-07': { foods: [{ id: 'x', name: 'Pizza', meal: 'brunch', kcal: 99999, P: -4, C: 30, F: 10 }] }, nope: {} } }) as { code: string; data: string };
    expect(r.code).toBe(CODE);
    const d = JSON.parse(r.data).days;
    expect(Object.keys(d)).toEqual(['2026-12-07']);
    expect(d['2026-12-07'].foods[0]).toMatchObject({ meal: 'snack', kcal: 10000, P: 0 });
  });
  it('Munchmark puts, MatFuel gets, without the team code, from munchmarkai.app', async () => {
    const env = box();
    const put = await worker.fetch(post('/link/put', { link: CODE, days: { '2026-12-07': day } }, 'https://munchmarkai.app'), env);
    expect(put.status).toBe(200);
    const got = await (await worker.fetch(post('/link/get', { link: CODE }), env)).json();
    expect(got.at).toEqual(expect.any(String));
    expect(got.days['2026-12-07']).toMatchObject({ water: 24, weight: 131.4, foods: [{ name: 'Eggs', meal: 'breakfast', min: 450 }] });
    // another code sees nothing; forget empties it
    expect((await (await worker.fetch(post('/link/get', { link: 'ZZZZZZZZZZZZZZZZZZZZ' }), env)).json()).at).toBeNull();
    await worker.fetch(post('/link/forget', { link: CODE }), env);
    expect((await (await worker.fetch(post('/link/get', { link: CODE }), env)).json()).at).toBeNull();
  });
  it('other sites still can’t use the other routes', async () => {
    const r = await worker.fetch(post('/sync', { code: 'mats' }, 'https://munchmarkai.app'), box());
    expect(r.status).toBe(403);
    const o = await worker.fetch(post('/link/get', { link: CODE }, 'https://evil.example'), box());
    expect(o.status).toBe(403);
  });
});

describe('when Gemini fails', () => {
  const ok = { candidates: [{ content: { parts: [{ text: JSON.stringify({ meals: { din: [opt('Chicken & rice', 28, 27, 12)] } }) }] } }] };
  const seq = (...rs: [number, object][]) => {
    const f = vi.fn();
    rs.forEach(([s, b]) => f.mockImplementationOnce(async () => new Response(JSON.stringify(b), { status: s })));
    return f;
  };
  it('tries the next model when one is overloaded or retired, and says which answered', async () => {
    const f = seq([503, { error: { message: 'The model is overloaded.' } }], [404, { error: { message: 'model not found' } }], [200, ok]);
    const r = await worker.fetch(post('/options', body()), env, undefined, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(3);
    expect(String(f.mock.calls[0][0])).toMatch(/gemini-flash-latest/);
    expect(String(f.mock.calls[1][0])).toMatch(/gemini-2\.5-flash:/);
  });
  it('asks for no thinking, and retries a model that doesn’t take that setting without it', async () => {
    const f = seq([400, { error: { message: 'Thinking level is not supported for this model.' } }], [200, ok]);
    const r = await worker.fetch(post('/options', body()), env, undefined, f as unknown as typeof fetch);
    expect(r.status).toBe(200);
    const first = JSON.parse(String((f.mock.calls[0][1] as RequestInit).body)), second = JSON.parse(String((f.mock.calls[1][1] as RequestInit).body));
    expect(first.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    expect(second.generationConfig.thinkingConfig).toBeUndefined();
    expect(String(f.mock.calls[1][0])).toMatch(/gemini-flash-latest/);
  });
  it('2.5 models get thinking turned off; lite models are left alone', async () => {
    const { thinkingFor } = await import('./meal-ai.js');
    expect(thinkingFor('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 });
    expect(thinkingFor('gemini-flash-lite-latest')).toBeNull();
  });
  it('passes on Google’s reason when every model fails, never the key', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Bad schema near AIzaSyFAKEFAKE' } }), { status: 400 }));
    const j = await (await worker.fetch(post('/options', body()), env, undefined, f as unknown as typeof fetch)).json();
    expect(j.error).toMatch(/couldn’t answer/);
    expect(j.detail).toMatch(/Bad schema/);
    expect(j.detail).not.toMatch(/AIza/);
  });
  it('a refused key stops at once', async () => {
    const f = seq([403, { error: { message: 'Permission denied' } }]);
    const j = await (await worker.fetch(post('/options', body()), env, undefined, f as unknown as typeof fetch)).json();
    expect(j.error).toMatch(/refused by Google/);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('turning on AI ideas makes one tiny real request', async () => {
    const f = seq([200, { candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }]);
    const r = await worker.fetch(post('/check', { code: 'mats', test: true }), env, undefined, f as unknown as typeof fetch);
    expect(await r.json()).toMatchObject({ ok: true, ready: true, model: 'gemini-flash-latest' });
    const bad = seq([429, {}], [429, {}], [429, {}]);
    expect((await worker.fetch(post('/check', { code: 'mats', test: true }), env, undefined, bad as unknown as typeof fetch)).status).toBe(429);
  });
});

describe('team schedule: the coach edits it, everyone reads it', () => {
  const team = () => ({ TEAM_CODE: 'mats', COACH_CODE: 'coach-only', ALLOWED_ORIGINS: 'https://team.example', STORE: memoryStore() });
  const sched = { events: [{ key: '2026-12-16', start: '2026-12-20', name: 'Tolton / Kirksville / Macon', weighTimes: ['06:30'] }, { start: '2027-01-02', end: '2027-01-03', name: 'New tournament' }], daysOff: ['2026-12-24'] };

  it('starts empty, so apps use their built-in schedule', async () => {
    const j = await (await worker.fetch(post('/schedule', {}), team())).json();
    expect(j.schedule).toBeNull();
  });
  it('the coach saves it with the coach code; anyone on the team site reads it without a code', async () => {
    const e = team();
    let r = await worker.fetch(post('/coach/schedule', { coach: 'coach-only', schedule: sched }), e);
    expect(r.status).toBe(200);
    const j = await (await worker.fetch(post('/schedule', {}), e)).json();
    expect(j.schedule.events.map((x: { name: string }) => x.name)).toEqual(['Tolton / Kirksville / Macon', 'New tournament']);
    expect(j.schedule.events[0].key).toBe('2026-12-16');      // a moved event keeps its id, so wrestlers' own changes still apply
    expect(j.schedule.events[1].key).toBe('2027-01-02');
    expect(j.schedule.daysOff).toEqual(['2026-12-24']);
    expect(j.updated).toBeTruthy();
    r = await worker.fetch(post('/coach/schedule', { coach: 'coach-only', schedule: null }), e);
    expect((await (await worker.fetch(post('/schedule', {}), e)).json()).schedule).toBeNull();
  });
  it('the team code or a wrong code can\'t change it', async () => {
    const e = team();
    expect((await worker.fetch(post('/coach/schedule', { coach: 'mats', code: 'mats', schedule: sched }), e)).status).toBe(401);
    expect((await worker.fetch(post('/coach/schedule', { coach: 'nope', schedule: sched }), e)).status).toBe(401);
    expect((await (await worker.fetch(post('/schedule', {}), e)).json()).schedule).toBeNull();
  });
  it('checks what the coach sends', () => {
    expect(readTeamSched({ events: [{ start: '2027-01-02' }] }).error).toMatch(/name/);
    expect(readTeamSched({ events: [{ name: 'X', start: 'soon' }] }).error).toMatch(/date/);
    expect(readTeamSched({ events: 'nope' }).error).toBeTruthy();
    const t = readTeamSched({ events: [{ name: ' X ', start: '2027-01-02', end: '2027-01-09', weighTimes: ['25:00', '07:00'], vs: ['A', ''] }], daysOff: ['bad', '2027-01-01'], week: ['break', 'lift', 'practice', 'lift', 'practice', 'practice', 'nope'] });
    expect(t.events[0]).toEqual({ key: '2027-01-02', start: '2027-01-02', name: 'X', weighTimes: ['', '07:00'], vs: ['A'] });
    expect(t.daysOff).toEqual(['2027-01-01']);
    expect(t.week).toBeUndefined();
  });
});
