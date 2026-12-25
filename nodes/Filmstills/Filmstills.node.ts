import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodeListSearchResult,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';

import { properties } from './descriptions';
import { simplifyFilm, simplifyLine, simplifySaved, simplifyShot } from './simplify';
import { apiRequest, apiRequestItems, download, pause, stopIfCancelled } from './transport';

const CLIP_TYPES: Record<string, string> = {
	gif: 'image/gif',
	mp4: 'video/mp4',
	webm: 'video/webm',
};
const CLIP_CHECK_INTERVAL = 3; // seconds

export class Filmstills implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Filmstills',
		name: 'filmstills',
		icon: {
			light: 'file:../../icons/filmstills.svg',
			dark: 'file:../../icons/filmstills.dark.svg',
		},
		group: ['input'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description:
			'Search shots from real films by description, image or line of dialogue, and get stills and clips',
		defaults: { name: 'Filmstills' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'filmstillsApi', required: true }],
		properties,
	};

	methods = {
		listSearch: {
			async searchFolders(
				this: ILoadOptionsFunctions,
				filter = '',
			): Promise<INodeListSearchResult> {
				const { data } = await apiRequest.call(this, 'GET', '/folders');
				return {
					results: (data as IDataObject[])
						.filter((folder) => String(folder.name).toLowerCase().includes(filter.toLowerCase()))
						.map((folder) => ({
							name: String(folder.name),
							value: String(folder.id),
							url: String(folder.url),
						})),
				};
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const result: INodeExecutionData[] = [];

		// The same read for several input items gives its results once, not once per item.
		const several = this.getInputData().length > 1;
		const done = new Set<string>();

		const runItem = async (i: number) => {
			const key = several ? readKey.call(this, i) : undefined;
			if (key !== undefined && done.has(key)) return;
			const items = await run.call(this, i);
			if (key !== undefined) done.add(key);
			result.push(...items.map((item) => ({ ...item, pairedItem: { item: i } })));
		};

		for (let i = 0; i < this.getInputData().length; i++) {
			stopIfCancelled.call(this, i);
			if (!this.continueOnFail()) {
				await runItem(i);
				continue;
			}
			try {
				await runItem(i);
			} catch (error) {
				stopIfCancelled.call(this, i);
				result.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}

		return [result];
	}
}

const asItems = (list: IDataObject[]): INodeExecutionData[] => list.map((json) => ({ json }));

// Operations that only read: the same parameters give the same results.
const READS = [
	'shot:search',
	'shot:searchByLine',
	'shot:getSimilar',
	'shot:get',
	'film:get',
	'film:getMany',
	'film:getShots',
];
const READ_PARAMETERS = [
	'query',
	'limit',
	'returnAll',
	'filters',
	'simplify',
	'shotId',
	'filmSlug',
	'people',
];

/** What a read operation of this item asks for; undefined when the operation changes something. */
function readKey(this: IExecuteFunctions, i: number): string | undefined {
	const action = `${this.getNodeParameter('resource', i)}:${this.getNodeParameter('operation', i)}`;
	if (!READS.includes(action)) return undefined;
	const values = READ_PARAMETERS.map((name) => this.getNodeParameter(name, i, null));
	return JSON.stringify([action, ...values]);
}

async function run(this: IExecuteFunctions, i: number): Promise<INodeExecutionData[]> {
	const action = `${this.getNodeParameter('resource', i)}:${this.getNodeParameter('operation', i)}`;

	switch (action) {
		case 'shot:search':
			return await searchPages.call(this, i, '/search', 60, simplifyShot);
		case 'shot:searchByLine':
			return await searchPages.call(this, i, '/lines', 50, simplifyLine);
		case 'shot:searchByImage':
			return await searchByImage.call(this, i);
		case 'shot:getSimilar': {
			const limit = Math.min(this.getNodeParameter('limit', i) as number, 60);
			const { data } = await apiRequest.call(
				this,
				'GET',
				`/frames/${shotId.call(this, i)}/similar`,
				{
					qs: { ...searchFilters.call(this, i), limit },
					itemIndex: i,
					reuse: true,
				},
			);
			return asItems(simplified.call(this, i, data as IDataObject[], simplifyShot));
		}
		case 'shot:get': {
			const people = this.getNodeParameter('people', i, '') as string;
			const shot = await apiRequest.call(this, 'GET', `/frames/${shotId.call(this, i)}`, {
				qs: people ? { [people]: 'true' } : {},
				itemIndex: i,
				reuse: true,
			});
			return asItems(simplified.call(this, i, [shot], simplifyShot));
		}
		case 'shot:getImage': {
			const image = await apiRequest.call(this, 'GET', `/frames/${shotId.call(this, i)}/image`, {
				qs: { w: this.getNodeParameter('width', i) as number },
				itemIndex: i,
			});
			return [await withFile.call(this, i, image, `${image.id}-${image.width}.webp`, 'image/webp')];
		}
		case 'shot:save':
			return await saveShot.call(this, i);
		case 'clip:create':
			return await createClip.call(this, i);
		case 'clip:get': {
			const clipId = segment.call(this, this.getNodeParameter('clipId', i), 'Clip ID', i);
			return [await clipItem.call(this, i, await getClip.call(this, i, clipId))];
		}
		case 'film:get': {
			const film = await apiRequest.call(this, 'GET', `/films/${filmSlug.call(this, i)}`, {
				itemIndex: i,
				reuse: true,
			});
			return asItems(simplified.call(this, i, [film], simplifyFilm));
		}
		case 'film:getMany': {
			const qs = this.getNodeParameter('filters', i) as IDataObject;
			return asItems(
				await apiRequestItems.call(
					this,
					'/films',
					{ qs: withoutEmpty(qs), itemIndex: i },
					filmLimit.call(this, i),
					100,
				),
			);
		}
		case 'film:getShots': {
			const shots = await apiRequestItems.call(
				this,
				`/films/${filmSlug.call(this, i)}/frames`,
				{
					qs: withoutEmpty(this.getNodeParameter('filters', i, {}) as IDataObject),
					itemIndex: i,
				},
				filmLimit.call(this, i),
				100,
			);
			return asItems(simplified.call(this, i, shots, simplifyShot));
		}
		default:
			throw new NodeOperationError(this.getNode(), `There is no operation '${action}'`, {
				itemIndex: i,
			});
	}
}

// Parameters

/** One part of a path. Never lets an ID reach another endpoint. */
function segment(this: IExecuteFunctions, value: unknown, parameter: string, i: number): string {
	const text = String(value ?? '').trim();
	if (/^\.*$/.test(text)) {
		throw new NodeOperationError(this.getNode(), `'${parameter}' is empty or not valid`, {
			itemIndex: i,
			description: `Fill in the '${parameter}' parameter.`,
		});
	}
	return encodeURIComponent(text);
}

function shotId(this: IExecuteFunctions, i: number): string {
	const value = this.getNodeParameter('shotId', i, '', { extractValue: true });
	return segment.call(this, value, 'Shot', i);
}

function filmSlug(this: IExecuteFunctions, i: number): string {
	const value = this.getNodeParameter('filmSlug', i, '', { extractValue: true });
	return segment.call(this, value, 'Film', i);
}

function filmLimit(this: IExecuteFunctions, i: number): number {
	return this.getNodeParameter('returnAll', i)
		? Infinity
		: (this.getNodeParameter('limit', i) as number);
}

const withoutEmpty = (values: IDataObject): IDataObject =>
	Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value !== null));

function searchFilters(this: IExecuteFunctions, i: number): IDataObject {
	const { color, ...filters } = this.getNodeParameter('filters', i) as IDataObject;
	// An AI agent or an expression may give the colors as text.
	const colors = Array.isArray(color) ? color.join(',') : (color ?? '');
	return withoutEmpty({ ...filters, color: colors });
}

function simplified(
	this: IExecuteFunctions,
	i: number,
	list: IDataObject[],
	simplify: (item: IDataObject) => IDataObject,
): IDataObject[] {
	return this.getNodeParameter('simplify', i) ? list.map(simplify) : list;
}

// Operations

async function searchPages(
	this: IExecuteFunctions,
	i: number,
	path: string,
	pageSize: number,
	simplify: (item: IDataObject) => IDataObject,
): Promise<INodeExecutionData[]> {
	const q = this.getNodeParameter('query', i) as string;
	const items = await apiRequestItems.call(
		this,
		path,
		{ qs: { ...searchFilters.call(this, i), q }, itemIndex: i },
		this.getNodeParameter('limit', i) as number,
		pageSize,
	);
	return asItems(simplified.call(this, i, items, simplify));
}

async function searchByImage(this: IExecuteFunctions, i: number): Promise<INodeExecutionData[]> {
	const fields: IDataObject = {
		...searchFilters.call(this, i),
		limit: Math.min(this.getNodeParameter('limit', i) as number, 120),
	};
	let body: IDataObject | FormData;

	if (this.getNodeParameter('imageSource', i) === 'url') {
		body = { ...fields, url: this.getNodeParameter('imageUrl', i) as string };
	} else {
		const field = this.getNodeParameter('inputBinaryField', i) as string;
		const { mimeType, fileName } = this.helpers.assertBinaryData(i, field);
		const file = await this.helpers.getBinaryDataBuffer(i, field);
		body = new FormData();
		for (const [name, value] of Object.entries(fields)) body.set(name, String(value));
		body.set('image', new Blob([new Uint8Array(file)], { type: mimeType }), fileName ?? 'image');
	}

	const { data } = await apiRequest.call(this, 'POST', '/search/image', { body, itemIndex: i });
	return asItems(simplified.call(this, i, data as IDataObject[], simplifyShot));
}

async function saveShot(this: IExecuteFunctions, i: number): Promise<INodeExecutionData[]> {
	const id = shotId.call(this, i);
	const locator = this.getNodeParameter('folder', i) as { mode: string; value: unknown };
	let folder = String(locator.value ?? '').trim();

	if (folder && locator.mode === 'name') {
		// Gives the folder you already have with this name, if there is one.
		const found = await apiRequest.call(this, 'POST', '/folders', {
			body: { name: folder },
			itemIndex: i,
		});
		folder = String(found.id);
	}

	const path = folder
		? `/folders/${segment.call(this, folder, 'Folder', i)}/frames/${id}`
		: `/saved/${id}`;
	const saved = await apiRequest.call(this, 'PUT', path, { itemIndex: i });
	return asItems(simplified.call(this, i, [saved], simplifySaved));
}

async function getClip(this: IExecuteFunctions, i: number, clipId: string): Promise<IDataObject> {
	const { clip } = await apiRequest.call(this, 'GET', `/clips/${clipId}`, { itemIndex: i });
	return clip as IDataObject;
}

async function createClip(this: IExecuteFunctions, i: number): Promise<INodeExecutionData[]> {
	const {
		maxWait = 180,
		time,
		end,
	} = this.getNodeParameter('options', i) as {
		maxWait?: number;
		time?: number;
		end?: number;
	};
	const body: IDataObject = { format: this.getNodeParameter('format', i) as string };
	if (end) Object.assign(body, { time: time ?? 0, end });

	const answer = await apiRequest.call(this, 'POST', `/frames/${shotId.call(this, i)}/clips`, {
		body,
		itemIndex: i,
	});
	let clip = answer.clip as IDataObject;
	if (!this.getNodeParameter('wait', i)) return [{ json: clip }];

	const deadline = Date.now() + maxWait * 1000;
	while (clip.status !== 'done' && clip.status !== 'failed') {
		if (Date.now() + CLIP_CHECK_INTERVAL * 1000 > deadline) {
			throw new NodeOperationError(
				this.getNode(),
				`The clip ${clip.id} is not ready after ${maxWait} seconds`,
				{
					itemIndex: i,
					description: "It may be ready later: use the Get operation, or raise 'Max Wait'.",
				},
			);
		}
		await pause.call(this, CLIP_CHECK_INTERVAL * 1000, i);
		clip = await getClip.call(this, i, String(clip.id));
	}

	if (clip.status === 'failed') {
		throw new NodeOperationError(this.getNode(), 'The clip could not be made', {
			itemIndex: i,
			description: clip.error ? String(clip.error) : undefined,
		});
	}
	return [await clipItem.call(this, i, clip)];
}

async function clipItem(
	this: IExecuteFunctions,
	i: number,
	clip: IDataObject,
): Promise<INodeExecutionData> {
	const format = String(clip.format);
	return await withFile.call(this, i, clip, `${clip.frame_id}.${format}`, CLIP_TYPES[format]);
}

/** Adds the file behind the link, when it is asked for and there is one. */
async function withFile(
	this: IExecuteFunctions,
	i: number,
	json: IDataObject,
	fileName: string,
	mimeType?: string,
): Promise<INodeExecutionData> {
	if (!json.url || !this.getNodeParameter('download', i, false)) return { json };
	const field = this.getNodeParameter('outputBinaryField', i) as string;
	const file = await download.call(this, String(json.url), i);
	return {
		json,
		binary: { [field]: await this.helpers.prepareBinaryData(file, fileName, mimeType) },
	};
}
