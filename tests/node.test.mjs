import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { context } from './context.mjs';

const require = createRequire(import.meta.url);
const { Filmstills } = require('../dist/nodes/Filmstills/Filmstills.node.js');
const { FilmstillsApi } = require('../dist/credentials/FilmstillsApi.credentials.js');
const { VERSION } = require('../dist/nodes/Filmstills/version.js');
const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

const node = new Filmstills();
const ID = '1RNJ47E65GH2BH8VGS9ZM5H3BV';
const shot = (id = ID) => ({
	id,
	timecode: '02:26:02',
	width: 1920,
	url: `https://filmstills.io/frame/${id}`,
	film: { title: 'Blade Runner 2049', year: 2017 },
});

const search = {
	resource: 'shot',
	operation: 'search',
	query: 'neon',
	limit: 50,
	filters: {},
	simplify: true,
};
const clip = {
	resource: 'clip',
	operation: 'create',
	shotId: ID,
	format: 'mp4',
	wait: true,
	options: {},
	download: false,
};
const refusal = (statusCode, code, headers = {}) => ({
	statusCode,
	headers,
	body: { error: { code, message: `refused: ${code}` } },
});

async function run(parameters, answers, options) {
	const fake = context(parameters, answers, options);
	const [items] = await node.execute.call(fake);
	return { items, requests: fake.requests };
}

async function fails(parameters, answers, options) {
	const fake = context(parameters, answers, options);
	const error = await node.execute.call(fake).then(
		() => assert.fail('the node did not stop'),
		(reason) => reason,
	);
	return { error, requests: fake.requests };
}

test('the version and the example are those of the package', () => {
	assert.equal(VERSION, read('package.json').version);
	const { nodes } = read('examples/line-to-clip.json');
	assert.ok(nodes.some((item) => item.type === '@filmstills/n8n-nodes-filmstills.filmstills'));
});

test('the node knows every parameter and value of the API', () => {
	const { paths } = read('openapi.json');
	const own = (resource, operation) =>
		node.description.properties.filter(
			({ displayOptions: { show = {} } = {} }) =>
				[undefined, resource].includes(show.resource?.[0]) &&
				(!show.operation || show.operation.includes(operation)),
		);
	const inside = (resource, operation, collection) =>
		own(resource, operation).find(({ name }) => name === collection)?.options ?? [];
	const check = (fields, options, skip) => {
		for (const { name, schema } of fields) {
			if (skip.includes(name)) continue;
			const option = options.find((item) => item.name === name);
			assert.ok(option, `no option for '${name}'`);
			if (schema.enum) {
				assert.deepEqual(
					option.options.map(({ value }) => value).sort(),
					[...schema.enum].sort(),
					name,
				);
			}
		}
	};
	const query = (path) => paths[path].get.parameters.filter((item) => item.in === 'query');
	const body = (path) =>
		Object.entries(paths[path].post.requestBody.content['application/json'].schema.properties).map(
			([name, schema]) => ({ name, schema }),
		);

	const paging = ['q', 'limit', 'cursor'];
	check(query('/search'), inside('shot', 'search', 'filters'), paging);
	check(query('/frames/{id}/similar'), inside('shot', 'getSimilar', 'filters'), paging);
	check(body('/search/image'), inside('shot', 'searchByImage', 'filters'), ['url', 'limit']);
	check(query('/lines'), inside('shot', 'searchByLine', 'filters'), paging);
	check(query('/films'), inside('film', 'getMany', 'filters'), paging);
	check(query('/films/{slug}/frames'), inside('film', 'getShots', 'filters'), paging);
	const people = inside('shot', 'get', 'people').filter(({ value }) => value);
	assert.deepEqual(
		people.map(({ value }) => value).sort(),
		query('/frames/{id}').map(({ name }) => name).sort(),
	);
	check(
		body('/frames/{id}/clips'),
		[...inside('clip', 'create', 'options'), ...own('clip', 'create')],
		[],
	);

	const colors = inside('shot', 'search', 'filters').find(({ name }) => name === 'color').options;
	const text = query('/search').find(({ name }) => name === 'color').description;
	for (const { value } of colors) assert.ok(text.includes(value), value);
});

test('the credential sends the key and is tested with a free-standing request', () => {
	const credential = new FilmstillsApi();
	assert.equal(
		credential.authenticate.properties.headers.Authorization,
		'=Bearer {{$credentials.apiKey}}',
	);
	assert.equal(credential.test.request.url, '/folders');
	assert.equal(credential.test.request.headers['User-Agent'], `filmstills-n8n/${VERSION}`);
	assert.equal(
		credential.properties.find(({ name }) => name === 'apiKey').typeOptions.password,
		true,
	);
});

test('search sends the filters, goes through the pages and stops at the limit', async () => {
	const page = (count, cursor) => ({
		body: { data: Array(count).fill(shot()), next_cursor: cursor },
	});
	const { items, requests } = await run(
		{ ...search, limit: 70, filters: { color: ['teal', 'orange'], shot: 'wide', film: '' } },
		[page(60, 'next'), page(60, 'more')],
	);
	assert.equal(items.length, 70);
	assert.equal(requests.length, 2);
	assert.equal(requests[0].url, 'https://api.test/v1/search');
	assert.deepEqual(requests[0].qs, { shot: 'wide', color: 'teal,orange', q: 'neon', limit: 60 });
	assert.equal(requests[1].qs.cursor, 'next');
	assert.equal(requests[0].headers['User-Agent'], `filmstills-n8n/${VERSION}`);
	assert.deepEqual(items[0], {
		json: {
			id: ID,
			film: 'Blade Runner 2049',
			year: 2017,
			timecode: '02:26:02',
			url: `https://filmstills.io/frame/${ID}`,
		},
		pairedItem: { item: 0 },
	});
});

test('without Simplify the answer stays as it is', async () => {
	const { items } = await run({ ...search, simplify: false }, [
		{ body: { data: [shot()], next_cursor: null } },
	]);
	assert.deepEqual(items[0].json, shot());
});

test('a line of dialogue tells when it has no shot', async () => {
	const line = {
		text: 'Hi',
		time: 1,
		end: 2,
		film: shot().film,
		frame: { ...shot('X'), placeholder: true },
	};
	const { items, requests } = await run({ ...search, operation: 'searchByLine' }, [
		{ body: { data: [line, { ...line, frame: shot() }], next_cursor: null } },
	]);
	assert.equal(requests[0].url, 'https://api.test/v1/lines');
	assert.deepEqual(
		items.map(({ json }) => [json.shot_id, json.placeholder]),
		[
			['X', true],
			[ID, false],
		],
	);
});

test('search by image sends a file or a link', async () => {
	const base = { ...search, operation: 'searchByImage', filters: { light: 'low_key' }, limit: 500 };
	const answer = () => ({ body: { data: [shot()] } });

	const link = await run({ ...base, imageSource: 'url', imageUrl: 'https://x.test/a.jpg' }, [
		answer(),
	]);
	assert.deepEqual(link.requests[0].body, {
		light: 'low_key',
		limit: 120,
		url: 'https://x.test/a.jpg',
	});

	const binary = { mimeType: 'image/png', fileName: 'a.png', file: Buffer.from('png') };
	const file = await run({ ...base, imageSource: 'binary', inputBinaryField: 'data' }, [answer()], {
		binary,
	});
	const form = file.requests[0].body;
	assert.equal(form.get('light'), 'low_key');
	assert.equal(form.get('image').type, 'image/png');
	assert.equal(await form.get('image').text(), 'png');
});

test('an image is downloaded without the key', async () => {
	const image = { id: ID, width: 1280, url: 'https://filmstills.io/i/x.webp' };
	const parameters = {
		resource: 'shot',
		operation: 'getImage',
		shotId: { mode: 'id', value: ID },
		width: 1280,
		download: true,
		outputBinaryField: 'still',
	};
	const { items, requests } = await run(parameters, [
		{ body: image },
		{ body: Buffer.from('webp') },
	]);
	assert.deepEqual(
		requests.map(({ withKey }) => withKey),
		[true, false],
	);
	assert.deepEqual(requests[0].qs, { w: 1280 });
	assert.equal(items[0].binary.still.fileName, `${ID}-1280.webp`);
	assert.equal(items[0].binary.still.file.toString(), 'webp');
});

test('a clip is ordered, waited for and downloaded', async () => {
	const queued = { id: 'clp_1', frame_id: ID, format: 'mp4', status: 'queued', url: null };
	const done = { ...queued, status: 'done', url: 'https://filmstills.io/c/1.mp4' };
	const { items, requests } = await run(
		{ ...clip, options: { time: 5, end: 7 }, download: true, outputBinaryField: 'data' },
		[
			{ statusCode: 202, body: { clip: queued } },
			{ body: { clip: done } },
			{ body: Buffer.from('mp4') },
		],
	);
	assert.deepEqual(requests[0].body, { format: 'mp4', time: 5, end: 7 });
	assert.equal(requests[1].url, 'https://api.test/v1/clips/clp_1');
	assert.equal(items[0].json.status, 'done');
	assert.equal(items[0].binary.data.mimeType, 'video/mp4');
});

test('a clip that failed or is late stops the node with a reason', async () => {
	const body = (status, error = null) => ({
		body: { clip: { id: 'clp_1', format: 'mp4', status, error } },
	});
	const failed = await fails(clip, [body('failed', 'The source is gone.')]);
	assert.equal(failed.error.description, 'The source is gone.');
	const late = await fails({ ...clip, options: { maxWait: 1 } }, [body('queued')]);
	assert.match(late.error.message, /clp_1 is not ready after 1 seconds/);
});

test('a shot is saved with or without a folder', async () => {
	const save = { resource: 'shot', operation: 'save', shotId: ID, simplify: false };
	const urls = async (folder, answers) =>
		(await run({ ...save, folder }, answers)).requests.map(({ method, url }) => `${method} ${url}`);
	const saved = { body: { id: ID } };
	assert.deepEqual(await urls({ mode: 'list', value: '' }, [saved]), [
		`PUT https://api.test/v1/saved/${ID}`,
	]);
	assert.deepEqual(await urls({ mode: 'id', value: 12 }, [saved]), [
		`PUT https://api.test/v1/folders/12/frames/${ID}`,
	]);
	assert.deepEqual(
		await urls({ mode: 'name', value: 'Neon' }, [{ statusCode: 201, body: { id: 7 } }, saved]),
		['POST https://api.test/v1/folders', `PUT https://api.test/v1/folders/7/frames/${ID}`],
	);
});

test('a simplified saved shot has its folders', async () => {
	const saved = {
		...shot(),
		folders: [{ id: 7, name: 'Neon' }],
		saved_at: 'now',
		film: { title: 'Blade Runner 2049' },
	};
	const save = {
		resource: 'shot',
		operation: 'save',
		shotId: ID,
		folder: { mode: 'id', value: '7' },
		simplify: true,
	};
	const { items } = await run(save, [{ body: saved }]);
	assert.equal(items[0].json.folders[0].name, 'Neon');
	assert.ok(!('year' in items[0].json));
});

test('films: all pages, and an ID never reaches another endpoint', async () => {
	const list = { resource: 'film', operation: 'getMany', returnAll: true, filters: { letter: '' } };
	const { items, requests } = await run(list, [
		{ body: { data: [{ slug: 'a' }], next_cursor: 'n' } },
		{ body: { data: [{ slug: 'b' }], next_cursor: null } },
	]);
	assert.deepEqual(
		items.map(({ json }) => json.slug),
		['a', 'b'],
	);
	assert.deepEqual(requests[0].qs, { limit: 100 });

	const film = { resource: 'film', operation: 'get', simplify: false };
	const odd = await run({ ...film, filmSlug: 'a/../b?c' }, [{ body: {} }]);
	assert.equal(odd.requests[0].url, 'https://api.test/v1/films/a%2F..%2Fb%3Fc');
	for (const filmSlug of ['', ' ', '..']) {
		const { error } = await fails({ ...film, filmSlug }, []);
		assert.match(error.message, /'Film' is empty or not valid/);
	}
});

test('people in the shot and shots of an actor are asked for only when wanted', async () => {
	const get = { resource: 'shot', operation: 'get', shotId: ID, simplify: true };
	const plain = await run(get, [{ body: shot() }]);
	assert.deepEqual(plain.requests[0].qs ?? {}, {});
	assert.ok(!('people' in plain.items[0].json));

	const people = [{ face: 'f1', named: true, person: { name: 'Ryan Gosling' }, character: 'K' }];
	const named = await run({ ...get, people: 'names' }, [{ body: { ...shot(), people } }]);
	assert.deepEqual(named.requests[0].qs, { names: 'true' });
	assert.deepEqual(named.items[0].json.people, people);

	const film = {
		resource: 'film',
		operation: 'getShots',
		filmSlug: 'alien-1979',
		returnAll: true,
		filters: { actor: 'sigourney-weaver' },
		simplify: true,
	};
	const shots = await run(film, [{ body: { data: [shot()], next_cursor: null } }]);
	assert.equal(shots.requests[0].qs.actor, 'sigourney-weaver');
});

test('a busy API is asked again, a used up plan is not', async () => {
	const good = { body: { data: [shot()], next_cursor: null } };
	const busy = await run(search, [refusal(429, 'rate_limited', { 'retry-after': '0' }), good]);
	assert.equal(busy.requests.length, 2);

	const used = await fails(search, [refusal(429, 'quota_exceeded', { 'retry-after': '0' })]);
	assert.equal(used.error.message, 'refused: quota_exceeded');
	assert.equal(used.error.httpCode, '429');

	const long = await fails(search, [refusal(503, 'busy', { 'retry-after': '600' })]);
	assert.equal(long.requests.length, 1);
});

test('a broken connection is tried again unless the request may have worked', async () => {
	const broken = () =>
		Object.assign(new Error('socket hang up'), { config: { headers: 'Bearer fs_secret' } });
	const read = await fails(search, [broken(), broken(), broken()]);
	assert.equal(read.requests.length, 3);
	assert.equal(read.error.message, 'Could not reach filmstills.io');
	assert.ok(!JSON.stringify(read.error).includes('fs_secret'));

	const order = await fails(clip, [broken()]);
	assert.equal(order.requests.length, 1);
});

test('with Continue On Fail the other items go on', async () => {
	const { items } = await run(
		[search, search],
		[refusal(422, 'query_too_short'), { body: { data: [shot()], next_cursor: null } }],
		{ continueOnFail: true },
	);
	assert.deepEqual(items[0], {
		json: { error: 'refused: query_too_short' },
		pairedItem: { item: 0 },
	});
	assert.deepEqual(items[1].pairedItem, { item: 1 });
});

test('the same search for every input item is sent once', async () => {
	const page = { body: { data: [shot()], next_cursor: null } };
	const same = await run([search, search, search], [page]);
	assert.equal(same.requests.length, 1);
	assert.deepEqual(
		same.items.map(({ pairedItem }) => pairedItem.item),
		[0],
	);

	const other = await run([search, { ...search, query: 'rain' }], [page, page]);
	assert.equal(other.requests.length, 2);
	assert.equal(other.items.length, 2);

	const orders = await run(
		[clip, clip],
		[
			{ body: { clip: { id: 'c1', status: 'done', format: 'mp4' } } },
			{ body: { clip: { id: 'c2', status: 'done', format: 'mp4' } } },
		],
	);
	assert.equal(orders.requests.length, 2);
	assert.equal(orders.items.length, 2);
});

test('Stop stops the node before the next item and while it waits', async () => {
	const stop = new AbortController();
	const fake = context([search, { ...search, query: 'rain' }], [], { signal: stop.signal });
	fake.helpers.httpRequestWithAuthentication = async (_credential, options) => {
		fake.requests.push(options);
		assert.equal(options.abortSignal, stop.signal);
		stop.abort();
		return { statusCode: 200, headers: {}, body: { data: [shot()], next_cursor: null } };
	};
	await assert.rejects(node.execute.call(fake), /The execution was stopped/);
	assert.equal(fake.requests.length, 1);

	const waiting = new AbortController();
	const started = Date.now();
	const clipFake = context(
		clip,
		[{ body: { clip: { id: 'c1', status: 'queued', format: 'mp4' } } }],
		{
			signal: waiting.signal,
		},
	);
	setTimeout(() => waiting.abort(), 50);
	await assert.rejects(node.execute.call(clipFake), /The execution was stopped/);
	assert.ok(Date.now() - started < 2000);
});
