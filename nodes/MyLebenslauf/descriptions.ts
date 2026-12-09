import type { INodeProperties } from 'n8n-workflow';

export const CV_TEMPLATES = [
	{ name: 'Business', value: 'vorlage-business' },
	{ name: 'Design', value: 'vorlage-design' },
	{ name: 'Creative', value: 'vorlage-kreativ' },
	{ name: 'Modern', value: 'vorlage-modern' },
	{ name: 'Tabular', value: 'vorlage-tabellarisch' },
	{ name: 'Tabular Creative', value: 'vorlage-tabellarisch-kreativ' },
];

export const COVER_LETTER_TEMPLATES = [
	{ name: 'Business', value: 'anschreiben-business' },
	{ name: 'Design', value: 'anschreiben-design' },
];

const show = (resource: string[], operation?: string[]) => ({
	show: operation ? { resource, operation } : { resource },
});

const binaryProperty = (
	resource: string[],
	operation: string[],
	description: string,
): INodeProperties => ({
	displayName: 'Put Output File in Field',
	name: 'binaryPropertyName',
	type: 'string',
	default: 'data',
	required: true,
	hint: 'The name of the output binary field to put the file in',
	description,
	displayOptions: show(resource, operation),
});

const limitFields = (
	resource: string[],
	operation: string[],
	max: number | undefined,
	hint?: string,
): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		...(hint ? { hint } : {}),
		displayOptions: show(resource, operation),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, ...(max ? { maxValue: max } : {}) },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: { show: { resource, operation, returnAll: [false] } },
	},
];

const jobFilterOptions: INodeProperties[] = [
	{
		displayName: 'Country',
		name: 'country',
		type: 'options',
		default: '',
		options: [
			{ name: 'Any', value: '' },
			{ name: 'Austria', value: 'AT' },
			{ name: 'Czechia', value: 'CZ' },
			{ name: 'Germany', value: 'DE' },
			{ name: 'Switzerland', value: 'CH' },
		],
	},
	{
		displayName: 'Place',
		name: 'place',
		type: 'string',
		default: '',
		placeholder: 'e.g. Berlin',
		description: 'City or region',
	},
	{
		displayName: 'Posted Within',
		name: 'postedWithinDays',
		type: 'options',
		default: 0,
		options: [
			{ name: 'Any Time', value: 0 },
			{ name: 'Last 24 Hours', value: 1 },
			{ name: 'Last 3 Days', value: 3 },
			{ name: 'Last 7 Days', value: 7 },
			{ name: 'Last 14 Days', value: 14 },
			{ name: 'Last 30 Days', value: 30 },
		],
	},
	{
		displayName: 'Search Words',
		name: 'query',
		type: 'string',
		default: '',
		placeholder: 'e.g. product manager',
		description: 'Words in the job title or the company name',
	},
	{
		displayName: 'Work Time',
		name: 'workTime',
		type: 'options',
		default: '',
		options: [
			{ name: 'Any', value: '' },
			{ name: 'Full Time', value: 'full' },
			{ name: 'Part Time', value: 'part' },
		],
	},
	{
		displayName: 'Workplace',
		name: 'workplace',
		type: 'options',
		default: '',
		options: [
			{ name: 'Any', value: '' },
			{ name: 'Hybrid', value: 'hybrid' },
			{ name: 'On Site', value: 'onsite' },
			{ name: 'Remote', value: 'remote' },
		],
	},
];

export const jobFilters = (resource: string[], operation: string[]): INodeProperties => ({
	displayName: 'Filters',
	name: 'filters',
	type: 'collection',
	placeholder: 'Add Filter',
	default: {},
	displayOptions: show(resource, operation),
	options: jobFilterOptions,
});

const savedSearchId = (operation: string[]): INodeProperties => ({
	displayName: 'Saved Search Name or ID',
	name: 'savedSearchId',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getSavedSearches' },
	required: true,
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	displayOptions: show(['savedSearch'], operation),
});

const documentFields = (resource: string): INodeProperties[] => [
	{
		displayName: 'Define Fields',
		name: 'fieldsMode',
		type: 'options',
		default: 'list',
		options: [
			{ name: 'Field by Field', value: 'list' },
			{ name: 'Using JSON', value: 'json' },
		],
		displayOptions: show([resource], ['update']),
	},
	{
		displayName: 'Fields',
		name: 'fieldValues',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Field',
		default: {},
		description:
			'Field names as stored by myLebenslauf, e.g. job1Stellenbezeichnung or profileBeschreibung. Use the Get operation to see them.',
		displayOptions: { show: { resource: [resource], operation: ['update'], fieldsMode: ['list'] } },
		options: [
			{
				displayName: 'Field',
				name: 'field',
				values: [
					{ displayName: 'Name', name: 'name', type: 'string', default: '' },
					{ displayName: 'Value', name: 'value', type: 'string', default: '' },
				],
			},
		],
	},
	{
		displayName: 'Fields (JSON)',
		name: 'fieldsJson',
		type: 'json',
		default: '{}',
		description: 'An object of field name to value, e.g. {"job1Zeitraum": "2021 - heute"}',
		displayOptions: { show: { resource: [resource], operation: ['update'], fieldsMode: ['json'] } },
	},
];

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Account', value: 'account' },
			{ name: 'AI Application', value: 'aiApplication' },
			{ name: 'Application', value: 'application' },
			{ name: 'Attachment', value: 'attachment' },
			{ name: 'Cover Letter', value: 'coverLetter' },
			{ name: 'CV', value: 'cv' },
			{ name: 'Job', value: 'job' },
			{ name: 'Saved Search', value: 'savedSearch' },
		],
		default: 'cv',
	},

	/* ------------------------------------------------------------ operations */
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['account']),
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get the account and its free downloads',
				action: 'Get the account',
			},
		],
		default: 'get',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['aiApplication']),
		options: [
			{
				name: 'Download PDF',
				value: 'downloadPdf',
				description: 'Download the application PDF an AI run made',
				action: 'Download an AI application PDF',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get the status of an AI run',
				action: 'Get an AI application',
			},
		],
		default: 'get',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['application']),
		options: [
			{
				name: 'Download PDF',
				value: 'downloadPdf',
				description: 'Cover letter, CV and attachments in one PDF (Premium)',
				action: 'Download the application PDF',
			},
		],
		default: 'downloadPdf',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['attachment']),
		options: [
			{
				name: 'Delete',
				value: 'delete',
				description: 'Remove an attachment',
				action: 'Delete an attachment',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List the attachments',
				action: 'Get many attachments',
			},
			{
				name: 'Upload',
				value: 'upload',
				description: 'Add a PDF to the application',
				action: 'Upload an attachment',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['coverLetter']),
		options: [
			{
				name: 'Download PDF',
				value: 'downloadPdf',
				description: 'Create the cover letter as PDF',
				action: 'Download the cover letter PDF',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get the cover letter fields',
				action: 'Get the cover letter',
			},
			{
				name: 'Get Download Link',
				value: 'getDownloadLink',
				description: 'Create the cover letter PDF and get a link to it, valid for 30 minutes',
				action: 'Get a cover letter download link',
			},
			{
				name: 'Save Version',
				value: 'saveVersion',
				description: 'Save the cover letter as a named version',
				action: 'Save a cover letter version',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Change cover letter fields',
				action: 'Update the cover letter',
			},
		],
		default: 'get',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['cv']),
		options: [
			{
				name: 'Download PDF',
				value: 'downloadPdf',
				description: 'Create the CV as PDF',
				action: 'Download the CV PDF',
			},
			{ name: 'Get', value: 'get', description: 'Get the CV fields', action: 'Get the CV' },
			{
				name: 'Get Download Link',
				value: 'getDownloadLink',
				description: 'Create the CV PDF and get a link to it, valid for 30 minutes',
				action: 'Get a CV download link',
			},
			{
				name: 'Save Version',
				value: 'saveVersion',
				description: 'Save the CV as a named version',
				action: 'Save a CV version',
			},
			{ name: 'Update', value: 'update', description: 'Change CV fields', action: 'Update the CV' },
		],
		default: 'get',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['job']),
		options: [
			{
				name: 'Apply With AI',
				value: 'applyWithAi',
				description:
					'Tailor the CV and cover letter to a job and create the application PDF (Premium)',
				action: 'Apply to a job with AI',
			},
			{
				name: 'Get Many Saved',
				value: 'getSaved',
				description: 'List the saved jobs',
				action: 'Get many saved jobs',
			},
			{
				name: 'Remove From Saved',
				value: 'unsave',
				description: 'Remove a job from the saved jobs',
				action: 'Remove a saved job',
			},
			{
				name: 'Save',
				value: 'save',
				description: 'Add a job to the saved jobs',
				action: 'Save a job',
			},
			{
				name: 'Search',
				value: 'search',
				description: 'Search open jobs, newest first',
				action: 'Search jobs',
			},
		],
		default: 'search',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show(['savedSearch']),
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Save a job search',
				action: 'Create a saved search',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a saved search',
				action: 'Delete a saved search',
			},
			{
				name: 'Get Jobs',
				value: 'getJobs',
				description: 'Get the jobs of a saved search',
				action: 'Get the jobs of a saved search',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List the saved searches',
				action: 'Get many saved searches',
			},
		],
		default: 'getAll',
	},

	/* ------------------------------------------------------------ CV and cover letter */
	...documentFields('cv'),
	...documentFields('coverLetter'),
	{
		displayName: 'Template',
		name: 'template',
		type: 'options',
		default: 'vorlage-business',
		options: CV_TEMPLATES,
		displayOptions: show(['cv'], ['downloadPdf', 'getDownloadLink']),
	},
	{
		displayName: 'Template',
		name: 'template',
		type: 'options',
		default: 'anschreiben-business',
		options: COVER_LETTER_TEMPLATES,
		displayOptions: show(['coverLetter'], ['downloadPdf', 'getDownloadLink']),
	},
	binaryProperty(
		['cv', 'coverLetter'],
		['downloadPdf'],
		'Free accounts use one of their monthly free downloads per PDF',
	),
	{
		displayName: 'Version Name',
		name: 'versionName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Project Manager - Siemens',
		description:
			'Shown in the history ("Verlauf") of the editor, where the version can be restored',
		displayOptions: show(['cv', 'coverLetter'], ['saveVersion']),
	},

	/* ------------------------------------------------------------ application */
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['application'], ['downloadPdf']),
		options: [
			{
				displayName: 'Attachment IDs',
				name: 'attachments',
				type: 'string',
				default: '',
				description:
					'Comma-separated IDs of the attachments to include, in this order. Empty: all of them.',
			},
			{
				displayName: 'Cover Letter Template',
				name: 'coverLetterTemplate',
				type: 'options',
				default: 'anschreiben-business',
				options: COVER_LETTER_TEMPLATES,
			},
			{
				displayName: 'CV Template',
				name: 'template',
				type: 'options',
				default: 'vorlage-business',
				options: CV_TEMPLATES,
			},
			{
				displayName: 'Include Cover Letter',
				name: 'includeCoverLetter',
				type: 'boolean',
				default: true,
				description: 'Whether to include the cover letter',
			},
			{
				displayName: 'Include CV',
				name: 'includeCv',
				type: 'boolean',
				default: true,
				description: 'Whether to include the CV',
			},
		],
	},
	binaryProperty(['application'], ['downloadPdf'], 'The application as one PDF'),

	/* ------------------------------------------------------------ attachments */
	...limitFields(
		['attachment'],
		['getAll'],
		undefined,
		'The API returns all attachments (at most 20) in one response, so there are no pages to follow',
	),
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		required: true,
		hint: 'The name of the input binary field containing the PDF',
		displayOptions: show(['attachment'], ['upload']),
	},
	{
		displayName: 'Attachment ID',
		name: 'attachmentId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: show(['attachment'], ['delete']),
	},

	/* ------------------------------------------------------------ jobs */
	jobFilters(['job', 'savedSearch'], ['search', 'create']),
	...limitFields(
		['job'],
		['search'],
		5000,
		'The node pages through the results itself. An account gets at most 5,000 jobs a day from searches.',
	),
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		required: true,
		default: '',
		description: 'The ID of a job, as returned by Search or the trigger',
		displayOptions: show(['job'], ['applyWithAi', 'save', 'unsave']),
	},
	...limitFields(
		['job'],
		['getSaved'],
		200,
		'The API returns all saved jobs (at most 200) in one response, so there are no pages to follow',
	),
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: true,
		description:
			'Whether to wait until the application is ready (usually about a minute, at most 5 minutes) and return the PDF',
		displayOptions: show(['job'], ['applyWithAi']),
	},
	{
		...binaryProperty(['job'], ['applyWithAi'], 'The finished application PDF'),
		displayOptions: {
			show: { resource: ['job'], operation: ['applyWithAi'], waitForCompletion: [true] },
		},
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['job'], ['applyWithAi']),
		options: [
			{
				displayName: 'Language',
				name: 'language',
				type: 'options',
				default: 'de',
				options: [
					{ name: 'English', value: 'en' },
					{ name: 'German', value: 'de' },
					{ name: 'Spanish', value: 'es' },
				],
				description: 'Language of the tailored application. Default: German.',
			},
		],
	},

	/* ------------------------------------------------------------ saved searches */
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['savedSearch'], ['create']),
		options: [
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				placeholder: 'e.g. Product jobs in Berlin',
				description: 'Empty: myLebenslauf names the search after its filters',
			},
		],
	},
	...limitFields(
		['savedSearch'],
		['getAll'],
		undefined,
		'The API returns all saved searches (at most 20) in one response, so there are no pages to follow',
	),
	savedSearchId(['delete', 'getJobs']),
	...limitFields(['savedSearch'], ['getJobs'], 500),

	/* ------------------------------------------------------------ AI applications */
	{
		displayName: 'Task ID',
		name: 'taskId',
		type: 'string',
		required: true,
		default: '',
		description: 'The ID returned by Job > Apply With AI',
		displayOptions: show(['aiApplication'], ['get', 'downloadPdf']),
	},
	binaryProperty(['aiApplication'], ['downloadPdf'], 'The application PDF'),
];
