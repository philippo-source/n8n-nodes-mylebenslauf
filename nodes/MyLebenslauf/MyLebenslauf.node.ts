import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	sleep,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodePropertyOptions,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { apiDownload, apiRequest, apiUpload, jobQuery } from '../shared/transport';
import { properties } from './descriptions';

const POLL_EVERY_MS = 5000;
const WAIT_AT_MOST_MS = 5 * 60 * 1000;
const PAGE_SIZE = 50;
const MAX_PAGES = 500;

/*
 * Programmatic rather than declarative: several operations need more than one request or a file
 * (PDF downloads and uploads, paging, and Apply With AI, which starts a background run and polls it
 * until the PDF exists).
 */
export class MyLebenslauf implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'myLebenslauf',
		name: 'myLebenslauf',
		icon: {
			light: 'file:../../icons/mylebenslauf.svg',
			dark: 'file:../../icons/mylebenslauf.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Edit your CV and cover letter, create PDFs, search jobs and apply with AI on myLebenslauf.online',
		defaults: { name: 'myLebenslauf' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'myLebenslaufApi', required: true }],
		properties,
	};

	methods = {
		loadOptions: {
			async getSavedSearches(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const answer = await apiRequest.call(this, 'GET', '/jobs/saved-searches');
				return ((answer.searches as IDataObject[]) || []).map((s) => ({
					name: String(s.name || JSON.stringify(s.filters)),
					value: String(s.id),
				}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const out = await run.call(this, resource, operation, i);
				for (const item of out) returnData.push({ ...item, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				// API errors arrive as NodeApiError already (shared/transport.ts), with the API's message and code
				const nodeError =
					error instanceof NodeApiError || error instanceof NodeOperationError
						? error
						: new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				throw nodeError;
			}
		}
		return [returnData];
	}
}

const one = (json: IDataObject): INodeExecutionData[] => [{ json }];
const many = (list: unknown): INodeExecutionData[] =>
	((list as IDataObject[]) || []).map((json) => ({ json }));

async function pdfItem(
	this: IExecuteFunctions,
	i: number,
	method: 'GET' | 'POST',
	path: string,
	body?: IDataObject,
): Promise<INodeExecutionData[]> {
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
	const { data, fileName, headers } = await apiDownload.call(this, method, path, body, i);
	const json: IDataObject = { fileName, sizeBytes: data.length };
	if (headers['x-free-downloads-left'] !== undefined)
		json.freeDownloadsLeft = Number(headers['x-free-downloads-left']);
	return [
		{
			json,
			binary: {
				[binaryPropertyName]: await this.helpers.prepareBinaryData(
					data,
					fileName,
					'application/pdf',
				),
			},
		},
	];
}

function documentFields(this: IExecuteFunctions, i: number): IDataObject {
	const mode = this.getNodeParameter('fieldsMode', i) as string;
	if (mode === 'json') {
		const raw = this.getNodeParameter('fieldsJson', i);
		const parsed = typeof raw === 'string' ? (JSON.parse(raw || '{}') as unknown) : raw;
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			throw new NodeOperationError(
				this.getNode(),
				'Fields (JSON) must be an object of field name to value',
				{ itemIndex: i },
			);
		}
		return parsed as IDataObject;
	}
	const list =
		(this.getNodeParameter('fieldValues.field', i, []) as Array<{ name: string; value: string }>) ||
		[];
	const fields: IDataObject = {};
	for (const { name, value } of list) if (name) fields[name.trim()] = value;
	return fields;
}

/**
 * Pages through a job list for the user: page 1, 2, ... until the API says there are no more
 * (`pages`), a short page arrives, or the limit is reached. MAX_PAGES is the API's own last page.
 *
 * The API hands an account at most 5,000 jobs a day from searches (429 JOB_QUOTA). When that runs out
 * in the middle of Return All, the jobs already fetched are returned rather than thrown away; a
 * request that gets nothing at all still fails with the error.
 */
async function limited(
	this: IExecuteFunctions,
	path: string,
	qs: IDataObject,
	key: string,
	returnAll: boolean,
	limit: number,
	itemIndex: number,
): Promise<IDataObject[]> {
	const out: IDataObject[] = [];
	for (let page = 1; page <= MAX_PAGES; page++) {
		// apiRequest throws NodeApiError already (shared/transport.ts); it is passed on unchanged
		const answer = await apiRequest
			.call(this, 'GET', path, undefined, { ...qs, page, limit: PAGE_SIZE }, itemIndex)
			.catch((error: NodeApiError) => {
				if (out.length && /JOB_QUOTA/.test(String(error.description))) return null;
				return Promise.reject(error);
			});
		if (!answer) break;
		const rows = (answer[key] as IDataObject[]) || [];
		out.push(...rows);
		if (!returnAll && out.length >= limit) return out.slice(0, limit);
		if (rows.length < PAGE_SIZE || page >= Number(answer.pages || 1)) break;
	}
	return returnAll ? out : out.slice(0, limit);
}

/**
 * Return All / Limit for the lists the API hands over whole in one response (saved jobs, saved
 * searches, attachments): there are no pages to follow, so Limit only cuts the list.
 */
function wholeList(this: IExecuteFunctions, list: unknown, itemIndex: number): IDataObject[] {
	const rows = (list as IDataObject[]) || [];
	if (this.getNodeParameter('returnAll', itemIndex, false) as boolean) return rows;
	return rows.slice(0, this.getNodeParameter('limit', itemIndex, 50) as number);
}

async function run(
	this: IExecuteFunctions,
	resource: string,
	operation: string,
	i: number,
): Promise<INodeExecutionData[]> {
	const key = `${resource}.${operation}`;
	switch (key) {
		case 'account.get':
			return one(await apiRequest.call(this, 'GET', '/me', undefined, undefined, i));

		case 'cv.get':
		case 'coverLetter.get': {
			const answer = await apiRequest.call(
				this,
				'GET',
				resource === 'cv' ? '/cv' : '/cover-letter',
				undefined,
				undefined,
				i,
			);
			return one(resource === 'cv' ? (answer.fields as IDataObject) : answer);
		}
		case 'cv.update':
		case 'coverLetter.update': {
			const fields = documentFields.call(this, i);
			return one(
				await apiRequest.call(
					this,
					'PATCH',
					resource === 'cv' ? '/cv' : '/cover-letter',
					{ fields },
					undefined,
					i,
				),
			);
		}
		case 'cv.saveVersion':
		case 'coverLetter.saveVersion': {
			const name = this.getNodeParameter('versionName', i) as string;
			return one(
				await apiRequest.call(this, 'POST', '/versions', { name, part: resource }, undefined, i),
			);
		}
		case 'cv.downloadPdf':
		case 'coverLetter.downloadPdf': {
			const template = this.getNodeParameter('template', i) as string;
			return pdfItem.call(this, i, 'POST', resource === 'cv' ? '/cv/pdf' : '/cover-letter/pdf', {
				template,
			});
		}
		case 'cv.getDownloadLink':
		case 'coverLetter.getDownloadLink': {
			// The PDF as a 30-minute link instead of a file: for an AI agent's chat or a message, which can
			// show a link but not a file. Made (and counted) once, here; the link can be opened repeatedly.
			const template = this.getNodeParameter('template', i) as string;
			return one(
				await apiRequest.call(
					this,
					'POST',
					resource === 'cv' ? '/cv/pdf-link' : '/cover-letter/pdf-link',
					{ template },
					undefined,
					i,
				),
			);
		}

		case 'application.downloadPdf': {
			const options = this.getNodeParameter('options', i, {}) as IDataObject;
			const body: IDataObject = { ...options };
			if (typeof options.attachments === 'string') {
				const ids = options.attachments
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean);
				if (ids.length) body.attachments = ids;
				else delete body.attachments;
			}
			return pdfItem.call(this, i, 'POST', '/application/pdf', body);
		}

		case 'attachment.getAll':
			return many(
				wholeList.call(
					this,
					(await apiRequest.call(this, 'GET', '/attachments', undefined, undefined, i)).attachments,
					i,
				),
			);
		case 'attachment.upload': {
			const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
			this.helpers.assertBinaryData(i, binaryPropertyName);
			const data = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
			return one(await apiUpload.call(this, '/attachments', data, i));
		}
		case 'attachment.delete': {
			const id = this.getNodeParameter('attachmentId', i) as string;
			return one(
				await apiRequest.call(
					this,
					'DELETE',
					`/attachments/${encodeURIComponent(id)}`,
					undefined,
					undefined,
					i,
				),
			);
		}

		case 'job.search': {
			const qs = jobQuery(this.getNodeParameter('filters', i, {}) as IDataObject);
			const returnAll = this.getNodeParameter('returnAll', i) as boolean;
			const limit = returnAll ? 0 : (this.getNodeParameter('limit', i) as number);
			return many(await limited.call(this, '/jobs', qs, 'jobs', returnAll, limit, i));
		}
		case 'job.getSaved': {
			return many(
				wholeList.call(
					this,
					(await apiRequest.call(this, 'GET', '/jobs/saved', undefined, undefined, i)).jobs,
					i,
				),
			);
		}
		case 'job.save': {
			const jobId = this.getNodeParameter('jobId', i) as string;
			const answer = await apiRequest.call(this, 'POST', '/jobs/saved', { jobId }, undefined, i);
			return one({ ...(answer.job as IDataObject), created: answer.created });
		}
		case 'job.unsave': {
			const jobId = this.getNodeParameter('jobId', i) as string;
			return one(
				await apiRequest.call(
					this,
					'DELETE',
					`/jobs/saved/${encodeURIComponent(jobId)}`,
					undefined,
					undefined,
					i,
				),
			);
		}
		case 'job.applyWithAi': {
			const jobId = this.getNodeParameter('jobId', i) as string;
			const options = this.getNodeParameter('options', i, {}) as IDataObject;
			const started = await apiRequest.call(
				this,
				'POST',
				`/jobs/${encodeURIComponent(jobId)}/apply-ai`,
				{ language: (options.language as string) || 'de' },
				undefined,
				i,
			);
			let task = started.task as IDataObject;
			if (!(this.getNodeParameter('waitForCompletion', i) as boolean)) return one(task);
			const until = Date.now() + WAIT_AT_MOST_MS;
			while (task.status === 'queued' || task.status === 'running') {
				if (Date.now() > until) {
					throw new NodeOperationError(
						this.getNode(),
						`The AI application is still running (task ${String(task.id)}). Get it later with AI Application > Get.`,
						{ itemIndex: i },
					);
				}
				await sleep(POLL_EVERY_MS);
				task = (
					await apiRequest.call(
						this,
						'GET',
						`/apply-ai/${encodeURIComponent(String(task.id))}`,
						undefined,
						undefined,
						i,
					)
				).task as IDataObject;
			}
			if (task.status !== 'done') {
				throw new NodeOperationError(
					this.getNode(),
					`The AI application failed: ${String(task.error || task.status)}`,
					{ itemIndex: i },
				);
			}
			if (!task.pdf) return one(task);
			const [item] = await pdfItem.call(
				this,
				i,
				'GET',
				`/apply-ai/${encodeURIComponent(String(task.id))}/pdf`,
			);
			return [{ json: { ...task, ...item.json }, binary: item.binary }];
		}

		case 'savedSearch.getAll':
			return many(
				wholeList.call(
					this,
					(await apiRequest.call(this, 'GET', '/jobs/saved-searches', undefined, undefined, i))
						.searches,
					i,
				),
			);
		case 'savedSearch.create': {
			const body = jobQuery(this.getNodeParameter('filters', i, {}) as IDataObject);
			const options = this.getNodeParameter('options', i, {}) as IDataObject;
			if (options.name) body.name = options.name;
			const answer = await apiRequest.call(
				this,
				'POST',
				'/jobs/saved-searches',
				body,
				undefined,
				i,
			);
			return one({ ...(answer.search as IDataObject), created: answer.created });
		}
		case 'savedSearch.delete': {
			const id = this.getNodeParameter('savedSearchId', i) as string;
			return one(
				await apiRequest.call(
					this,
					'DELETE',
					`/jobs/saved-searches/${encodeURIComponent(id)}`,
					undefined,
					undefined,
					i,
				),
			);
		}
		case 'savedSearch.getJobs': {
			const id = this.getNodeParameter('savedSearchId', i) as string;
			const returnAll = this.getNodeParameter('returnAll', i) as boolean;
			const limit = returnAll ? 0 : (this.getNodeParameter('limit', i) as number);
			return many(
				await limited.call(
					this,
					`/jobs/saved-searches/${encodeURIComponent(id)}/jobs`,
					{},
					'jobs',
					returnAll,
					limit,
					i,
				),
			);
		}

		case 'aiApplication.get': {
			const id = this.getNodeParameter('taskId', i) as string;
			return one(
				(
					await apiRequest.call(
						this,
						'GET',
						`/apply-ai/${encodeURIComponent(id)}`,
						undefined,
						undefined,
						i,
					)
				).task as IDataObject,
			);
		}
		case 'aiApplication.downloadPdf': {
			const id = this.getNodeParameter('taskId', i) as string;
			return pdfItem.call(this, i, 'GET', `/apply-ai/${encodeURIComponent(id)}/pdf`);
		}
	}
	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for "${resource}"`,
		{ itemIndex: i },
	);
}
