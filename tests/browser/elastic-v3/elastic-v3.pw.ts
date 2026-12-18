import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const api = 'http://127.0.0.1:4185';

test.beforeEach(async ({ context }) => {
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && ['4185', '4186'].includes(url.port)
      ? route.continue() : route.abort();
  });
});

test('saved catalogue, chronological selection, refresh, exact map and approval followed by Undo', async ({ page, request }, info) => {
  const seed = await request.post(api + '/fixture/seed');
  expect(seed.ok()).toBe(true);
  const fixture = await seed.json();
  const original = (await (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json()).rows;
  await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + fixture.routes[0]);
  await page.getByRole('button', { name: 'AI Smart Add' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText(/12 remaining/)).toBeVisible();
  await page.getByRole('button', { name: 'Day 1 only' }).click();
  await expect(page.getByText(/16 remaining/)).toBeVisible();

  const stop9 = page.getByRole('checkbox', { name: 'Elastica Stop 09', exact: true });
  const stop10 = page.getByRole('checkbox', { name: 'Elastica Stop 10', exact: true });
  await stop10.check();
  await stop9.check();
  await expect(page.getByRole('region', { name: 'Requested hotspots' }).getByRole('listitem')).toHaveText([
    /Elastica Stop 10/, /Elastica Stop 09/,
  ]);
  await expect(page.getByText('2 of 2 requested hotspots fit')).toBeVisible({ timeout: 12_000 });
  await page.screenshot({ path: info.outputPath('full-set-preview.png'), fullPage: true });
  await page.reload();
  await page.getByRole('button', { name: 'AI Smart Add' }).click();
  await expect(page.getByRole('region', { name: 'Requested hotspots' }).getByRole('listitem')).toHaveText([
    /Elastica Stop 10/, /Elastica Stop 09/,
  ]);
  await page.getByRole('button', { name: 'Day 1 only' }).click();
  await page.getByRole('button', { name: 'Review route' }).click({ timeout: 12_000 });
  const exact = page.getByRole('region', { name: 'Exact route review' });
  await expect(exact).toBeVisible({ timeout: 12_000 });
  await exact.getByRole('button', { name: 'Show map for Day 1' }).click();
  await expect(exact.locator('svg').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('exact-map.png'), fullPage: true });
  for (const checkbox of await exact.getByRole('checkbox').all()) await checkbox.check();
  await exact.getByRole('button', { name: 'Confirm changes' }).click();
  await expect(page.getByRole('button', { name: 'Undo Smart Add' })).toBeVisible({ timeout: 12_000 });

  const saved = await (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json();
  const inserted = saved.rows.timeline.filter(row => row.item_type === 4 && fixture.places.slice(8,10).includes(row.hotspot_ID));
  expect(inserted).toHaveLength(2);
  expect(inserted.every(row => row.selection_source === 'elastic-manual' && row.selection_reason)).toBe(true);
  expect(saved.rows.timeline.filter(row => row.itinerary_route_ID === fixture.routes[1])).toEqual(
    original.timeline.filter(row => row.itinerary_route_ID === fixture.routes[1]));
  await page.reload();
  await page.getByRole('button', { name: 'Undo Smart Add' }).click();
  const undoResponse = page.waitForResponse(response => response.url().endsWith('/undo') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Restore day', exact: true }).click();
  expect((await undoResponse).ok()).toBe(true);
  await expect(page.getByRole('dialog', { name: /Undo Smart Add/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo Smart Add' })).toHaveCount(0);
  const restored = await (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json();
  expect(restored.rows).toEqual(original);
});

test('settings disabled returns the existing V2 launch and no authorized usage request', async ({ page, request }) => {
  const seed = await request.post(api + '/fixture/seed');
  const fixture = await seed.json();
  await request.post(api + '/fixture/flag?enabled=false');
  try {
    const rejected = await request.post(api + '/api/v1/itineraries/' + fixture.plan + '/routes/' +
      fixture.routes[0] + '/smart-add/elastic/open', { data: { mode: 'stay' } });
    expect(rejected.status()).toBe(404);
    await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + fixture.routes[0]);
    await page.getByRole('button', { name: 'AI Smart Add' }).click();
    await expect(page.getByRole('button', { name: 'Classic Smart Add' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'API usage' })).toHaveCount(0);
  } finally {
    await request.post(api + '/fixture/flag?enabled=true');
  }
});

test('priced vehicle review shows charges and a measured map, then Undo restores fleet after refresh', async ({ page, request }) => {
  const fixture = await (await request.post(api + '/fixture/seed?conditional=true&priced=true')).json();
  const route = fixture.routes[1];
  const state = async () => (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json();
  const before = await state();
  await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + route + '&day=2');
  await page.getByRole('button', { name: 'AI Smart Add' }).click();
  await page.getByRole('button', { name: 'Day 2 only' }).click();
  await page.getByRole('checkbox', { name: 'Elastica Stop 13', exact: true }).check();
  await page.getByRole('button', { name: 'Review route' }).click({ timeout: 15_000 });
  const review = page.getByRole('region', { name: 'Exact route review' });
  await expect(review.getByText(/Vehicle total \(includes parking\)/)).toContainText('₹3,300.00');
  await review.getByRole('button', { name: 'Show map for Day 2' }).click();
  await expect(review.locator('svg').first()).toBeVisible();
  const confirm = review.getByRole('button', { name: 'Confirm changes' });
  const price = review.getByRole('checkbox', { name: 'Approve the reviewed charge changes' });
  for (const consent of await review.getByRole('checkbox').all()) await consent.check();
  await price.uncheck();
  await expect(confirm).toBeDisabled();
  await price.check();
  await confirm.click();
  await expect(page.getByRole('button', { name: 'Undo Smart Add' })).toBeVisible({ timeout: 15_000 });
  expect((await state()).fleet.vendors[0].vehicle_grand_total).toBeGreaterThan(before.fleet.vendors[0].vehicle_grand_total);
  await page.reload();
  await page.getByRole('button', { name: 'Undo Smart Add' }).click();
  const undone = page.waitForResponse(response => response.url().endsWith('/undo') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Restore day', exact: true }).click();
  expect((await undone).ok()).toBe(true);
  expect((await state()).fleet).toEqual(before.fleet);
});

test('conditional, FIFO and missing-road previews stay unsaved', async ({ page, request }, info) => {
  const setup = async (scenario: string, day: number, indexes: number[]) => {
    const fixture = await (await request.post(api + '/fixture/seed' + scenario)).json();
    const route = fixture.routes[day - 1];
    const prefix = api + '/api/v1/itineraries/' + fixture.plan + '/routes/' + route + '/smart-add/elastic/';
    const open = await (await request.post(prefix + 'open', { data: { mode: 'day' } })).json();
    const edit = await request.post(prefix + 'drafts/' + open.draft.id + '/events', { data: {
      expectedVersion: open.draft.version, mutationId: randomUUID(),
      actions: indexes.map(index => ({ type: 'add', venueId: fixture.places[index] })),
    } });
    expect(edit.status()).toBe(201);
    await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + route + '&day=' + day);
    await page.getByRole('button', { name: 'AI Smart Add' }).click();
    await page.getByRole('button', { name: 'Day ' + day + ' only' }).click();
    return fixture;
  };
  await setup('?conditional=true', 2, [12,13]);
  await expect(page.getByRole('button', { name: 'Keep normal hours' })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('conditional.png'), fullPage: true });
  await setup('?fifo=true', 1, [8,9,10,11,12]);
  await expect(page.getByText(/Oldest eligible request proposed for removal/)).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('fifo.png'), fullPage: true });
  await request.post(api + '/fixture/roads?missing=true');
  try {
    await setup('', 1, [8]);
    await expect(page.getByText(/Some road or venue evidence is missing/)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Confirm changes' })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('unknown-road.png'), fullPage: true });
  } finally {
    await request.post(api + '/fixture/roads?missing=false');
  }
});
