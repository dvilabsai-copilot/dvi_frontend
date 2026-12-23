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
  await expect(page.getByRole('button', { name: / only$/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Whole stay' }).click();
  await expect(page.getByText(/12 remaining/)).toBeVisible();
  await page.getByRole('button', { name: / only$/ }).click();
  await expect(page.getByRole('button', { name: / only$/ })).toHaveAttribute('aria-pressed', 'true');

  const stop9 = page.getByRole('checkbox', { name: 'Elastica Stop 09', exact: true });
  const stop10 = page.getByRole('checkbox', { name: 'Elastica Stop 10', exact: true });
  await stop10.check();
  await stop9.check();
  const options = page.getByRole('button', {name:'Options',exact:true});
  if (await options.isVisible()) await options.click();
  await expect(page.getByRole('region', { name: 'Requested hotspots' }).getByRole('listitem')).toHaveText([
    /Elastica Stop 10/, /Elastica Stop 09/,
  ]);
  await expect(page.getByText('2 of 2 requests',{exact:true}).first()).toBeVisible({ timeout: 12_000 });
  await page.screenshot({ path: info.outputPath('full-set-preview.png'), fullPage: true });
  await page.reload();
  await page.getByRole('button', { name: 'AI Smart Add' }).click();
  if (await options.isVisible()) await options.click();
  await expect(page.getByRole('region', { name: 'Requested hotspots' }).getByRole('listitem')).toHaveText([
    /Elastica Stop 10/, /Elastica Stop 09/,
  ]);
  await page.getByRole('button', { name: / only$/ }).click();
  const exact = page.getByRole('region', { name: 'Exact route review' });
  await expect(exact).toBeVisible({ timeout: 12_000 });
  const inlineMap = exact.getByRole('figure', { name: 'Proposed route map' });
  await expect(inlineMap.getByText(/OpenStreetMap contributors/)).toBeVisible();
  await inlineMap.scrollIntoViewIfNeeded();
  await expect(inlineMap).toBeInViewport();
  await page.screenshot({ path: info.outputPath('exact-map.png'), fullPage: true });
  await page.getByRole('button', { name: 'Apply this plan' }).click();
  const approval = page.getByRole('dialog', { name: 'Confirm plan changes' });
  if (await approval.isVisible()) {
    for (const checkbox of await approval.getByRole('checkbox').all()) await checkbox.check();
    await approval.getByRole('button', { name: 'Confirm and apply' }).click();
  }
  await expect(page.getByRole('button', { name: 'Undo Smart Add' })).toBeVisible({ timeout: 12_000 });

  const saved = await (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json();
  const inserted = saved.rows.timeline.filter(row => row.item_type === 4 && fixture.places.slice(8,10).includes(row.hotspot_ID));
  expect(inserted).toHaveLength(2);
  expect(inserted.every(row => row.selection_source === 'elastic-manual' && row.selection_reason)).toBe(true);
  expect(saved.rows.timeline.filter(row => row.itinerary_route_ID === fixture.routes[1])).toEqual(
    original.timeline.filter(row => row.itinerary_route_ID === fixture.routes[1]));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Rebuild Route' })).toBeEnabled();
  await page.getByRole('button', { name: info.project.name === 'local-desktop' ? 'Rebuild Route' : 'Undo Smart Add' }).click();
  const undoResponse = page.waitForResponse(response => response.url().endsWith('/undo') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Restore day', exact: true }).click();
  expect((await undoResponse).ok()).toBe(true);
  await expect(page.getByRole('dialog', { name: /Undo Smart Add/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo Smart Add' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rebuild Route' })).toHaveCount(0);
  const restored = await (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json();
  expect(restored.rows).toEqual(original);
});

test('settings disabled returns an unavailable state and no authorized usage request', async ({ page, request }) => {
  const seed = await request.post(api + '/fixture/seed');
  const fixture = await seed.json();
  await request.post(api + '/fixture/flag?enabled=false');
  try {
    const rejected = await request.post(api + '/api/v1/itineraries/' + fixture.plan + '/routes/' +
      fixture.routes[0] + '/smart-add/elastic/open', { data: { mode: 'stay' } });
    expect(rejected.status()).toBe(404);
    await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + fixture.routes[0]);
    await page.getByRole('button', { name: 'AI Smart Add' }).click();
    await expect(page.getByText('Smart Add unavailable')).toBeVisible();
    await expect(page.getByText(/Classic|Smart Add V2/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'API usage' })).toHaveCount(0);
  } finally {
    await request.post(api + '/fixture/flag?enabled=true');
  }
});

test('reopened drafts show the exact museum move without a separate timing action', async ({ page, request }) => {
  test.setTimeout(90_000);
  const seed = await request.post(api + '/fixture/seed?legacy=eligible');
  expect(seed.ok()).toBe(true);
  const fixture = await seed.json();
  const route = fixture.routes[0];
  const state = async () => (await (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json()).rows;
  const original = await state();
  const museum = original.timeline.find(row => row.itinerary_route_ID === route && row.hotspot_ID === fixture.places[0] && row.item_type === 4);
  expect(museum).toBeTruthy();
  const endpoint = api + '/api/v1/itineraries/' + fixture.plan + '/routes/' + route + '/smart-add/elastic/';
  const opened = await request.post(endpoint + 'open', { data: { mode: 'stay' } });
  expect(opened.ok()).toBe(true);
  const { draft } = await opened.json();
  const legacyEdit = await request.post(endpoint + 'drafts/' + draft.id + '/events', { data: {
    expectedVersion: draft.version, mutationId: randomUUID(), actions: [
      { type: 'add', venueId: fixture.places[12] },
      { type: 'decline-retiming', routeId: route, rowId: museum.route_hotspot_ID, declined: true },
    ],
  } });
  expect(legacyEdit.ok()).toBe(true);
  await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + route);
  const show = async () => {
    await page.getByRole('button', { name: 'AI Smart Add', exact: true }).click();
    const options = page.getByRole('button', { name: 'Options', exact: true });
    if (await options.isVisible()) await options.click();
    await expect(page.getByRole('region', { name: 'Exact route review' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Move Elastica Stop 01 from/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Keep saved visit time|Reconsider changing the time/i })).toHaveCount(0);
  };
  await show();
  await page.reload();
  await show();
  const exact = page.getByRole('region', { name: 'Exact route review' });
  await page.getByRole('button', { name: 'Apply this plan' }).click();
  const approval = page.getByRole('dialog', { name: 'Confirm plan changes' });
  await expect(approval.getByRole('checkbox', { name: /Approve moving Elastica Stop 01/ })).not.toBeChecked();
  await expect(approval.getByRole('button', { name: 'Confirm and apply' })).toBeDisabled();
  await approval.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(exact.getByRole('button', { name: /Keep saved visit time|Reconsider changing the time/i })).toHaveCount(0);
  expect(await state()).toEqual(original);
});

test('priced vehicle review shows charges and a measured map, then Undo restores fleet after refresh', async ({ page, request }) => {
  const fixture = await (await request.post(api + '/fixture/seed?conditional=true&priced=true')).json();
  const route = fixture.routes[1];
  const state = async () => (await request.get(api + '/fixture/state?plan=' + fixture.plan)).json();
  const before = await state();
  await page.goto('/tests/browser/elastic-v3/elastic-v3.html?plan=' + fixture.plan + '&route=' + route + '&day=2');
  await page.getByRole('button', { name: 'AI Smart Add' }).click();
  await page.getByRole('button', { name: / only$/ }).click();
  await page.getByRole('checkbox', { name: 'Elastica Stop 13', exact: true }).check();
  const review = page.getByRole('region', { name: 'Exact route review' });
  await expect(review.getByText(/OpenStreetMap contributors/).first()).toBeVisible({ timeout: 25_000 });
  await page.getByRole('button', { name: 'Apply this plan' }).click({ timeout: 15_000 });
  const approval = page.getByRole('dialog', { name: 'Confirm plan changes' });
  await expect(approval.getByText(/Vehicle total \(includes parking\)/)).toContainText('₹3,300.00');
  const confirm = approval.getByRole('button', { name: 'Confirm and apply' });
  const price = approval.getByRole('checkbox', { name: 'Approve the reviewed charge changes' });
  for (const consent of await approval.getByRole('checkbox').all()) await consent.check();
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
    await page.getByRole('button', { name: / only$/ }).click();
    const options = page.getByRole('button', {name:'Options',exact:true});
    if (await options.isVisible()) await options.click();
    return fixture;
  };
  await setup('?conditional=true', 2, [12,13]);
  await expect(page.getByRole('button', { name: 'Keep normal hours' })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('conditional.png'), fullPage: true });
  await setup('?fifo=true', 1, [8,9,10,11,12]);
  await expect(page.getByText(/Oldest eligible request proposed for removal/).first()).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: info.outputPath('fifo.png'), fullPage: true });
  await request.post(api + '/fixture/roads?missing=true');
  try {
    await setup('', 1, [8]);
    await expect(page.getByText(/Some road or venue evidence is missing/)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Apply this plan' })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('unknown-road.png'), fullPage: true });
  } finally {
    await request.post(api + '/fixture/roads?missing=false');
  }
});
test('T23 T25 T27 T33 real itinerary page opens one planner and reviews ordered requests without applying', async ({ page, request },info) => {
  test.setTimeout(120_000);
  const fixture = await (await request.post(api+'/fixture/seed')).json();
  const state = async () => (await (await request.get(api+'/fixture/state?plan='+fixture.plan)).json()).rows;
  const original = await state();
  page.on('pageerror', error=>console.error(error.message));
  await page.route('**/itineraries/details/**', route=>route.fulfill({json:{
    planId:fixture.plan,quoteId:fixture.quote,dateRange:'1 Feb 2099 – 2 Feb 2099',adults:2,roomCount:1,
    extraBed:0,childWithBed:0,childWithoutBed:0,children:0,infants:0,overallCost:0,vehicles:[],hotels:[],
    days:fixture.routes.map((id:number,i:number)=>({id,dayNumber:i+1,date:'2099-02-0'+(i+1),departure:'Airport',
      arrival:'Hotel',distance:'12.50',startTime:'09:00 AM',endTime:'06:00 PM',segments:[]})),
  }}));
  await page.goto('/tests/browser/elastic-v3/itinerary.html?quote='+fixture.quote);
  await page.getByRole('button',{name:'AI Smart Add',exact:true}).first().click({timeout:20000});
  await page.getByRole('button', { name: 'Whole stay' }).click();
  await expect(page.getByText(/12 remaining/)).toBeVisible();
  await expect(page.getByText(/Classic Smart Add|Smart Add V2/)).toHaveCount(0);
  const options = page.getByRole('button',{name:'Options',exact:true});
  for(const day of [1,2,1,2,1]){
    if(await options.isVisible()) await options.click();
    await page.getByRole('button',{name:new RegExp('^Day '+day+' ·')}).click();
    await expect(page.getByText('Saved Day '+day+' · Timeline and map')).toHaveCount(1);
    await expect(page.getByRole('button',{name:'Show map',exact:true})).toHaveCount(1);
  }
  await page.getByRole('button',{name:'Show map',exact:true}).click();
  await expect(page.getByText(/OpenStreetMap contributors/).first()).toBeVisible({timeout:15000});
  await page.getByRole('button',{name:/ only$/}).click();
  const places = page.getByRole('button',{name:'Places',exact:true});
  if(await places.isVisible()) await places.click();
  await expect(page.getByRole('button', { name: / only$/ })).toHaveAttribute('aria-pressed', 'true');
  const [quickPick] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/quick-pick')),
    page.getByRole('button',{name:'Pick 5',exact:true}).click(),
  ]);
  expect(quickPick.ok()).toBeTruthy();
  const picked = await quickPick.json();
  expect(picked.venueIds).toHaveLength(5);
  if(await options.isVisible()) await options.click();
  await expect(page.getByRole('region', { name: /^Option \d ·/ })).toHaveCount(3);
  const apply = page.getByRole('button',{name:'Apply this plan'});
  await expect(apply).toBeEnabled({timeout:20000});
  await expect(page.getByRole('region',{name:'Requested hotspots'}).getByRole('listitem')).toHaveCount(5);
  const sizes = info.project.name==='local-mobile' ? [[390,844]] : [[1536,1024],[1366,936],[1366,768],[1024,768],[1600,900]];
  const capture = async (step:string)=>{
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await expect(apply).toBeInViewport();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({path:info.outputPath(step+'-'+width+'.png'),scale:'css'});
    }
  };
  await expect(page.getByRole('region',{name:'Exact route review'})).toBeVisible({timeout:20000});
  await capture('workspace');
  await page.getByRole('button',{name:'Edit manually'}).click();
  const move = page.getByRole('button',{name:/Move .* down/}).first();
  await move.click();
  await expect(apply).toBeEnabled({timeout:20000});
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await state()).toEqual(original);
});
