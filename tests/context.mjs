/** A stand-in for n8n: parameters of each item, answers of the API in order, and a record of the requests. */
export function context(parameters, answers, { binary, continueOnFail = false, signal } = {}) {
	const list = Array.isArray(parameters) ? parameters : [parameters];
	const requests = [];
	const next = (options, withKey) => {
		// The node reuses its objects between requests, so keep a copy of what was sent.
		requests.push({ ...options, qs: { ...options.qs }, withKey });
		const answer = answers.shift();
		if (!answer) throw new Error(`no answer prepared for ${options.method} ${options.url}`);
		if (answer instanceof Error) throw answer;
		return { statusCode: 200, headers: {}, ...answer };
	};
	return {
		requests,
		getInputData: () => list.map(() => ({ json: {} })),
		getNode: () => ({ id: '1', name: 'Filmstills', type: 'filmstills', typeVersion: 1 }),
		continueOnFail: () => continueOnFail,
		getExecutionCancelSignal: () => signal,
		getCredentials: async () => ({ apiKey: 'fs_secret', baseUrl: 'https://api.test/v1' }),
		getNodeParameter(name, item, fallback, options) {
			const value = list[item][name] ?? fallback;
			if (value === undefined)
				throw new Error(`the node asked for a parameter that is not set: ${name}`);
			return options?.extractValue && typeof value === 'object' ? value.value : value;
		},
		helpers: {
			httpRequestWithAuthentication: async (_credential, options) => next(options, true),
			httpRequest: async (options) => next(options, false),
			assertBinaryData: () => binary,
			getBinaryDataBuffer: async () => binary.file,
			prepareBinaryData: async (file, fileName, mimeType) => ({ file, fileName, mimeType }),
		},
	};
}
