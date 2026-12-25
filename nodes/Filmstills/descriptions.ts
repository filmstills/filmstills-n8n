import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

const show = (resource: string, operation: string[]) => ({
	show: { resource: [resource], operation },
});

const SEARCHES = ['search', 'searchByImage', 'getSimilar'];

const kinds: INodePropertyOptions[] = [
	{ name: 'Animation', value: 'animation' },
	{ name: 'Film', value: 'film', description: 'Live action' },
	{ name: 'Series', value: 'series', description: 'TV series, live action and animated' },
];

const shotLocator: INodeProperties = {
	displayName: 'Shot',
	name: 'shotId',
	type: 'resourceLocator',
	required: true,
	default: { mode: 'id', value: '' },
	description: 'The shot to work with. Searches return its ID.',
	modes: [
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 1RNJ47E65GH2BH8VGS9ZM5H3BV',
		},
		{
			displayName: 'By URL',
			name: 'url',
			type: 'string',
			placeholder: 'e.g. https://filmstills.io/frame/1RNJ47E65GH2BH8VGS9ZM5H3BV',
			extractValue: { type: 'regex', regex: 'filmstills\\.io/frame/([0-9A-Za-z]+)' },
		},
	],
};

const operations: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Clip', value: 'clip' },
			{ name: 'Film', value: 'film' },
			{ name: 'Shot', value: 'shot' },
		],
		default: 'shot',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['shot'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a shot',
				description: 'Get one shot with its film, its length and its neighbours',
			},
			{
				name: 'Get Image',
				value: 'getImage',
				action: 'Get an image of a shot',
				description: 'Get a link to the image of a shot, and the file itself if you need it',
			},
			{
				name: 'Get Similar',
				value: 'getSimilar',
				action: 'Get similar shots',
				description: 'Find shots that look like this one, from any film',
			},
			{
				name: 'Save',
				value: 'save',
				action: 'Save a shot',
				description: 'Add a shot to your saved shots on filmstills.io, and to a folder if you like',
			},
			{
				name: 'Search by Image',
				value: 'searchByImage',
				action: 'Search shots by image',
				description: 'Find shots that look like an image',
			},
			{
				name: 'Search by Line of Dialogue',
				value: 'searchByLine',
				action: 'Search shots by line of dialogue',
				description: 'Find where a line is spoken, and the shot on screen at that moment',
			},
			{
				name: 'Search by Text',
				value: 'search',
				action: 'Search shots by text',
				description: 'Find shots that match a description of the frame',
			},
		],
		default: 'search',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['clip'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a clip',
				description: 'Order a short video clip of a shot and wait until it is ready',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a clip',
				description: 'Get the state of an ordered clip, with a download link when it is ready',
			},
		],
		default: 'create',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['film'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a film',
				description: 'Get a film and its numbers: shot length, aspect ratio, palette and more',
			},
			{
				name: 'Get Best Shots',
				value: 'getShots',
				action: 'Get best shots of a film',
				description: 'Get the best shots of a film, at most two per scene',
			},
			{
				name: 'Get Many',
				value: 'getMany',
				action: 'Get many films',
				description: 'Retrieve a list of films',
			},
		],
		default: 'getMany',
	},
];

const inputs: INodeProperties[] = [
	{
		displayName: 'Description',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. neon rain at night',
		description:
			'What one frame shows, in English: people, objects, place, light, framing. 2–200 characters.',
		displayOptions: show('shot', ['search']),
	},
	{
		displayName: 'Line',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: "e.g. you're gonna need a bigger boat",
		description: 'The line or a part of it, in English. 2–200 characters.',
		displayOptions: show('shot', ['searchByLine']),
	},
	{
		displayName: 'Image Source',
		name: 'imageSource',
		type: 'options',
		options: [
			{ name: 'Binary File', value: 'binary', description: 'A file from a previous node' },
			{ name: 'URL', value: 'url', description: 'A public link' },
		],
		default: 'binary',
		displayOptions: show('shot', ['searchByImage']),
	},
	{
		displayName: 'Input Binary Field',
		name: 'inputBinaryField',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the input field containing the image',
		description: 'JPEG, PNG or WebP, up to 5 MB',
		displayOptions: {
			show: { resource: ['shot'], operation: ['searchByImage'], imageSource: ['binary'] },
		},
	},
	{
		displayName: 'Image URL',
		name: 'imageUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. https://example.com/reference.jpg',
		description:
			'A public link to a JPEG, PNG or WebP image up to 5 MB, or to a filmstills.io shot',
		displayOptions: {
			show: { resource: ['shot'], operation: ['searchByImage'], imageSource: ['url'] },
		},
	},
	{ ...shotLocator, displayOptions: show('shot', ['get', 'getImage', 'getSimilar', 'save']) },
	{ ...shotLocator, displayOptions: show('clip', ['create']) },
	{
		displayName: 'Clip ID',
		name: 'clipId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. clp_01k3x8',
		displayOptions: show('clip', ['get']),
	},
	{
		displayName: 'Film',
		name: 'filmSlug',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'slug', value: '' },
		description: 'The film to work with. The film list returns its slug.',
		modes: [
			{
				displayName: 'By Slug',
				name: 'slug',
				type: 'string',
				placeholder: 'e.g. blade-runner-2049-2017',
			},
			{
				displayName: 'By URL',
				name: 'url',
				type: 'string',
				placeholder: 'e.g. https://filmstills.io/film/blade-runner-2049-2017',
				extractValue: { type: 'regex', regex: 'filmstills\\.io/film/([^/?#]+)' },
			},
		],
		displayOptions: show('film', ['get', 'getShots']),
	},
	{
		displayName: 'Folder',
		name: 'folder',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		description: 'Leave empty to save the shot without a folder',
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchFolders', searchable: true },
			},
			{
				displayName: 'By Name',
				name: 'name',
				type: 'string',
				placeholder: 'e.g. Neon nights',
				hint: 'A folder that does not exist yet will be created',
			},
			{ displayName: 'By ID', name: 'id', type: 'string', placeholder: 'e.g. 12' },
		],
		displayOptions: show('shot', ['save']),
	},
	{
		displayName: 'Width',
		name: 'width',
		type: 'options',
		options: [
			{ name: '960 Px', value: 960 },
			{ name: '1280 Px', value: 1280 },
			{ name: '1920 Px', value: 1920 },
		],
		default: 960,
		description: 'Width of the image. Each link counts as a download in your plan.',
		displayOptions: show('shot', ['getImage']),
	},
	{
		displayName: 'Format',
		name: 'format',
		type: 'options',
		options: [
			{ name: 'GIF', value: 'gif', description: 'No sound' },
			{ name: 'MP4', value: 'mp4', description: 'Best for editing' },
			{ name: 'WebM', value: 'webm' },
		],
		default: 'mp4',
		displayOptions: show('clip', ['create']),
	},
	{
		displayName: 'Wait Until Ready',
		name: 'wait',
		type: 'boolean',
		default: true,
		description:
			'Whether to wait until the clip is ready, usually 10 to 60 seconds. If off, ask for it later with the Get operation.',
		displayOptions: show('clip', ['create']),
	},
];

const downloads: INodeProperties[] = [
	{
		displayName: 'Download File',
		name: 'download',
		type: 'boolean',
		default: false,
		description: 'Whether to download the file into a binary field, not only return its link',
		displayOptions: show('shot', ['getImage']),
	},
	{
		displayName: 'Download File',
		name: 'download',
		type: 'boolean',
		default: false,
		description: 'Whether to download the file into a binary field, not only return its link',
		displayOptions: { show: { resource: ['clip'], operation: ['create'], wait: [true] } },
	},
	{
		displayName: 'Download File',
		name: 'download',
		type: 'boolean',
		default: false,
		description: 'Whether to download the clip into a binary field when it is ready',
		displayOptions: show('clip', ['get']),
	},
	{
		displayName: 'Put Output File in Field',
		name: 'outputBinaryField',
		type: 'string',
		required: true,
		default: 'data',
		hint: 'The name of the output binary field to put the file in',
		displayOptions: { show: { download: [true] } },
	},
];

const lists: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: show('film', ['getMany', 'getShots']),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: {
			show: { resource: ['film'], operation: ['getMany', 'getShots'], returnAll: [false] },
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: show('shot', ['search', 'searchByLine']),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		hint: 'Up to 120',
		displayOptions: show('shot', ['searchByImage']),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		description: 'Max number of results to return',
		hint: 'Up to 60',
		displayOptions: show('shot', ['getSimilar']),
	},
	{
		displayName: 'People in the Shot',
		name: 'people',
		type: 'options',
		options: [
			{ name: 'Do Not Return', value: '' },
			{
				name: 'Faces and Names',
				value: 'names',
				description: 'Also the actor and the character. Names have a daily limit.',
			},
			{
				name: 'Faces Only',
				value: 'faces',
				description: 'Where each face is, and whether we know the name',
			},
		],
		default: '',
		description: 'Whether to add the faces in the shot, as fractions of the image',
		displayOptions: show('shot', ['get']),
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: show('shot', ['get', 'save', 'searchByLine', ...SEARCHES]),
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: show('film', ['get', 'getShots']),
	},
];

const filmFilter: INodeProperties = {
	displayName: 'Film Slug',
	name: 'film',
	type: 'string',
	default: '',
	placeholder: 'e.g. blade-runner-2049-2017',
	description: 'Search inside one film',
};

const shotFilters: INodeProperties[] = [
	{
		displayName: 'Aspect Ratio',
		name: 'aspect',
		type: 'options',
		options: ['1.33', '1.66', '1.78', '1.85', '2.0', '2.39'].map((value) => ({
			name: value,
			value,
		})),
		default: '2.39',
	},
	{
		displayName: 'Colors',
		name: 'color',
		type: 'multiOptions',
		options: [
			{ name: 'Black and White', value: 'bw' },
			{ name: 'Blue', value: 'blue' },
			{ name: 'Brown', value: 'brown' },
			{ name: 'Green', value: 'green' },
			{ name: 'Orange', value: 'orange' },
			{ name: 'Pink', value: 'pink' },
			{ name: 'Purple', value: 'purple' },
			{ name: 'Red', value: 'red' },
			{ name: 'Teal', value: 'teal' },
			{ name: 'Yellow', value: 'yellow' },
		],
		default: [],
		description: 'One color, or two that are both in the shot. Black and white goes alone.',
	},
	{
		displayName: 'Decade',
		name: 'decade',
		type: 'options',
		options: Array.from({ length: 10 }, (_, index) => String(1930 + index * 10)).map(
			(value) => ({ name: `${value}s`, value }),
		),
		default: '2010',
	},
	{
		displayName: 'Faces',
		name: 'faces',
		type: 'options',
		options: [
			{ name: 'None', value: '0' },
			{ name: 'One', value: '1' },
			{ name: 'Two', value: '2' },
			{ name: 'Three or More', value: '3+' },
		],
		default: '1',
		description: 'Exactly this many faces in the frame',
	},
	filmFilter,
	{
		displayName: 'Kind',
		name: 'kind',
		type: 'options',
		options: kinds,
		default: 'film',
	},
	{
		displayName: 'Light',
		name: 'light',
		type: 'options',
		options: [
			{ name: 'High Key', value: 'high_key', description: 'Bright' },
			{ name: 'Low Key', value: 'low_key', description: 'Dark' },
			{ name: 'Normal', value: 'normal' },
		],
		default: 'low_key',
	},
	{
		displayName: 'Shot Size',
		name: 'shot',
		type: 'options',
		options: [
			{ name: 'Close-Up', value: 'closeup' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'Wide', value: 'wide' },
		],
		default: 'wide',
	},
];

const actorFilter: INodeProperties = {
	displayName: 'Actor',
	name: 'actor',
	type: 'string',
	default: '',
	placeholder: 'e.g. ryan-gosling',
	description: 'Only shots with this actor, by name or slug. Works on Pro ×10 only.',
};

const filters: INodeProperties[] = [
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('shot', ['search']),
		options: [actorFilter, ...shotFilters],
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('shot', ['searchByImage', 'getSimilar']),
		options: shotFilters,
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('shot', ['searchByLine']),
		options: [filmFilter],
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('film', ['getShots']),
		options: [
			{
				...actorFilter,
				description:
					'All shots of this actor in the film, by name or slug, instead of the best shots. Works on Pro ×10 only.',
			},
		],
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('film', ['getMany']),
		options: [
			{
				displayName: 'Decade',
				name: 'decade',
				type: 'options',
				options: Array.from({ length: 13 }, (_, index) => 1900 + index * 10).map((value) => ({
					name: `${value}s`,
					value,
				})),
				default: 2010,
			},
			{
				displayName: 'First Letter',
				name: 'letter',
				type: 'string',
				default: '',
				placeholder: 'e.g. B',
				description:
					'First letter of the English title without "The", "A" or "An", or # for digits and other signs',
			},
			{
				displayName: 'Kind',
				name: 'kind',
				type: 'options',
				options: kinds,
				default: 'film',
			},
			{
				displayName: 'Sort By',
				name: 'sort',
				type: 'options',
				options: [
					{ name: 'Number of Shots', value: 'frames', description: 'Most shots first' },
					{ name: 'Title', value: 'title' },
					{ name: 'Year', value: 'year', description: 'Newest first' },
				],
				default: 'title',
			},
		],
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('clip', ['create']),
		options: [
			{
				displayName: 'Line End',
				name: 'end',
				type: 'number',
				default: 0,
				description: "End of a line of dialogue in seconds: 'end' of Search by Line of Dialogue",
			},
			{
				displayName: 'Line Start',
				name: 'time',
				type: 'number',
				default: 0,
				description:
					"Start of a line of dialogue in seconds: 'time' of Search by Line of Dialogue. With 'Line End', the clip covers the whole line.",
			},
			{
				displayName: 'Max Wait',
				name: 'maxWait',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 180,
				description: 'How many seconds to wait until the clip is ready',
			},
		],
	},
];

export const properties: INodeProperties[] = [
	...operations,
	...inputs,
	...downloads,
	...lists,
	...filters,
];
