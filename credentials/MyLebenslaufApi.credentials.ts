import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class MyLebenslaufApi implements ICredentialType {
	name = 'myLebenslaufApi';

	displayName = 'myLebenslauf API';

	icon: Icon = {
		light: 'file:../icons/mylebenslauf.svg',
		dark: 'file:../icons/mylebenslauf.dark.svg',
	};

	documentationUrl = 'https://mylebenslauf.online/docs/api/';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'myl_...',
			description:
				'Create a key in the myLebenslauf editor: profile menu, Settings, API, Create key. It is shown only once.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://mylebenslauf.online',
			description: 'Leave as it is, unless myLebenslauf support asked you to use another address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}/api/v1',
			url: '/me',
			method: 'GET',
		},
	};
}
