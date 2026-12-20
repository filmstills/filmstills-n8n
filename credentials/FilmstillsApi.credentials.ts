import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

import { USER_AGENT } from '../nodes/Filmstills/version';

export class FilmstillsApi implements ICredentialType {
	name = 'filmstillsApi';

	displayName = 'Filmstills API';

	icon: Icon = {
		light: 'file:../icons/filmstills.svg',
		dark: 'file:../icons/filmstills.dark.svg',
	};

	documentationUrl = 'https://filmstills.io/docs/api?utm_source=n8n';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'fs_...',
			description:
				'Create a key at <a href="https://filmstills.io/account/api?utm_source=n8n" target="_blank">filmstills.io/account/api</a>; the free plan includes the API',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'hidden',
			default: 'https://filmstills.io/api/v1',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } },
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/folders',
			headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
		},
	};
}
