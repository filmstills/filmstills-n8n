import {
	NodeApiError,
	NodeOperationError,
	sleep,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type IHttpRequestOptions,
	type ILoadOptionsFunctions,
	type JsonObject,
} from 'n8n-workflow';

import { USER_AGENT } from './version';

type Context = IExecuteFunctions | ILoadOptionsFunctions;

interface Answer {
	statusCode: number;
	headers: IDataObject;
	body: unknown;
}

interface ApiRequest {
	qs?: IDataObject;
	body?: IDataObject | FormData;
	itemIndex?: number;
	/** The same GET in one run of the node gives the answer it already got. */
	reuse?: boolean;
}

// Answers of the current run, so that every input item does not search again for the same thing.
const answers = new WeakMap<object, Map<string, Promise<IDataObject>>>();

/** Set when the user pressed Stop. Older n8n has no such signal. */
export function cancelSignal(this: Context): AbortSignal | undefined {
	const context = this as Partial<IExecuteFunctions>;
	return context.getExecutionCancelSignal?.();
}

/** Throws when the user pressed Stop, so the node does not go on with the next item. */
export function stopIfCancelled(this: Context, itemIndex: number): void {
	if (cancelSignal.call(this)?.aborted) {
		throw new NodeOperationError(this.getNode(), 'The execution was stopped', { itemIndex });
	}
}

/** Waits, unless the user presses Stop. In short steps: older n8n cannot cut a sleep short. */
export async function pause(this: Context, ms: number, itemIndex: number): Promise<void> {
	const until = Date.now() + ms;
	for (;;) {
		stopIfCancelled.call(this, itemIndex);
		const left = until - Date.now();
		if (left <= 0) return;
		await sleep(Math.min(left, PAUSE_STEP));
	}
}

const MAX_RETRIES = 2;
const PAUSE_STEP = 250; // ms; how soon Stop is noticed while the node waits
const MAX_RETRY_WAIT = 60; // seconds; when the API asks for more, the node stops instead

// Worth another try: the request was refused before any work was done.
const RETRY_CODES = ['rate_limited', 'too_many_at_once', 'busy'];

const isObject = (value: unknown): value is IDataObject =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** One request to the API. Repeats it when the API is busy or the connection breaks. */
export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	request: ApiRequest = {},
): Promise<IDataObject> {
	if (!request.reuse || method !== 'GET') return await send.call(this, method, path, request);

	let run = answers.get(this);
	if (!run) answers.set(this, (run = new Map()));
	const key = `${path}?${JSON.stringify(request.qs ?? {})}`;
	let answer = run.get(key);
	if (!answer) {
		answer = send.call(this, method, path, request);
		run.set(key, answer);
		// A failed request is tried again by the next item.
		answer.catch(() => run.delete(key));
	}
	return await answer;
}

async function send(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	{ qs = {}, body, itemIndex = 0 }: ApiRequest,
): Promise<IDataObject> {
	const { baseUrl } = await this.getCredentials<{ baseUrl: string }>('filmstillsApi');
	const options: IHttpRequestOptions = {
		method,
		url: baseUrl + path,
		qs,
		body,
		headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
		json: !(body instanceof FormData),
		timeout: 30_000,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		abortSignal: cancelSignal.call(this),
	};
	const safe = method !== 'POST'; // a POST may have worked before the connection broke

	for (let attempt = 0; ; attempt++) {
		stopIfCancelled.call(this, itemIndex);
		const last = attempt === MAX_RETRIES;
		let wait = 0.5 * 2 ** attempt;
		let answer: Answer;
		try {
			answer = (await this.helpers.httpRequestWithAuthentication.call(
				this,
				'filmstillsApi',
				options,
			)) as Answer;
		} catch (error) {
			stopIfCancelled.call(this, itemIndex);
			if (!safe || last) throw connectionError.call(this, error, itemIndex);
			await pause.call(this, wait * 1000, itemIndex);
			continue;
		}

		const data = parse(answer.body);
		if (answer.statusCode < 300 && isObject(data)) return data;

		const problem = isObject(data) && isObject(data.error) ? data.error : {};
		const again =
			RETRY_CODES.includes(String(problem.code)) ||
			(safe && [502, 503, 504].includes(answer.statusCode));
		const retryAfter = Number.parseFloat(String(answer.headers['retry-after']));
		if (!Number.isNaN(retryAfter)) wait = retryAfter;
		if (!again || last || wait > MAX_RETRY_WAIT) {
			throw apiError.call(this, answer.statusCode, problem, itemIndex);
		}
		await pause.call(this, wait * 1000, itemIndex);
	}
}

/** Goes through the pages until there are enough items. Each page is one call of the plan. */
export async function apiRequestItems(
	this: Context,
	path: string,
	{ qs = {}, itemIndex }: ApiRequest,
	limit: number,
	pageSize: number,
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let query: IDataObject = { ...qs, limit: Math.min(limit, pageSize) };
	for (;;) {
		const page = await apiRequest.call(this, 'GET', path, { qs: query, itemIndex, reuse: true });
		items.push(...(page.data as IDataObject[]));
		if (items.length >= limit || !page.next_cursor) return items.slice(0, limit);
		query = { ...query, cursor: page.next_cursor };
	}
}

/** The file behind a link to an image or a clip. The link is signed, so the API key is not sent. */
export async function download(
	this: IExecuteFunctions,
	url: string,
	itemIndex: number,
): Promise<Buffer> {
	let answer: Answer;
	try {
		answer = (await this.helpers.httpRequest({
			url,
			headers: { 'User-Agent': USER_AGENT },
			encoding: 'arraybuffer',
			timeout: 120_000,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		})) as Answer;
	} catch (error) {
		throw connectionError.call(this, error, itemIndex);
	}
	if (answer.statusCode >= 300) {
		throw new NodeOperationError(
			this.getNode(),
			`The file could not be downloaded: the site answered ${answer.statusCode}`,
			{ itemIndex, description: 'Links live for 1 hour. Run the node again to get a new one.' },
		);
	}
	return Buffer.from(answer.body as ArrayBuffer);
}

function parse(body: unknown): unknown {
	if (typeof body !== 'string') return body;
	try {
		return JSON.parse(body);
	} catch {
		return undefined;
	}
}

function apiError(this: Context, status: number, problem: IDataObject, itemIndex: number) {
	const hint =
		status === 401
			? 'Check the API key in the credential. Keys are at https://filmstills.io/account/api.'
			: problem.code === 'quota_exceeded'
				? 'Plans: https://filmstills.io/pricing.'
				: undefined;
	return new NodeApiError(this.getNode(), problem as JsonObject, {
		message: String(problem.message ?? `The filmstills API answered ${status}`),
		description: hint,
		httpCode: String(status),
		itemIndex,
	});
}

/** Only the text of the original error: the error itself carries the request with the API key. */
function connectionError(this: Context, error: unknown, itemIndex: number) {
	const reason = error instanceof Error ? error.message : String(error);
	return new NodeApiError(this.getNode(), { message: reason } as JsonObject, {
		message: 'Could not reach filmstills.io',
		description: reason,
		itemIndex,
	});
}
