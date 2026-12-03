import {
	NodeConnectionTypes,
	type IDataObject,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodePropertyOptions,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';
import { apiRequest, jobQuery } from '../shared/transport';
import { jobFilters } from '../MyLebenslauf/descriptions';

const BATCH = 100;

/*
 * New jobs on myLebenslauf's job board, by polling. The API's `firstSeenAfter` returns the jobs the
 * daily sync found after a moment, oldest first, each with `firstSeenAt`; the newest one seen is kept
 * in the workflow's static data and is where the next poll starts. On activation the cursor starts
 * at "now", so a new workflow does not fire for every job already on the board.
 */
export class MyLebenslaufTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'myLebenslauf Trigger',
		name: 'myLebenslaufTrigger',
		icon: {
			light: 'file:../../icons/mylebenslauf.svg',
			dark: 'file:../../icons/mylebenslauf.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["source"] === "savedSearch" ? "New job in saved search" : "New job"}}',
		description:
			'Starts the workflow when the myLebenslauf job board finds a new job matching a search',
		defaults: { name: 'myLebenslauf Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'myLebenslaufApi', required: true }],
		properties: [
			{
				displayName:
					'The job board is refreshed once a day, so polling every hour or a few times a day is enough',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Trigger On',
				name: 'source',
				type: 'options',
				noDataExpression: true,
				default: 'search',
				options: [
					{ name: 'New Job Matching a Saved Search', value: 'savedSearch' },
					{ name: 'New Job Matching These Filters', value: 'search' },
				],
			},
			{
				displayName: 'Saved Search Name or ID',
				name: 'savedSearchId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getSavedSearches' },
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: { show: { source: ['savedSearch'] } },
			},
			{
				displayName: 'Search Words',
				name: 'query',
				type: 'string',
				default: '',
				placeholder: 'e.g. product manager',
				description: 'Words in the job title or the company name. Empty: every new job.',
				displayOptions: { show: { source: ['search'] } },
			},
			{
				...jobFilters([], []),
				displayOptions: { show: { source: ['search'] } },
			},
		],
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

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const source = this.getNodeParameter('source') as string;
		const path =
			source === 'savedSearch'
				? `/jobs/saved-searches/${encodeURIComponent(this.getNodeParameter('savedSearchId') as string)}/jobs`
				: '/jobs';
		const qs: IDataObject =
			source === 'savedSearch'
				? {}
				: jobQuery({
						query: this.getNodeParameter('query', ''),
						...(this.getNodeParameter('filters', {}) as IDataObject),
					});

		// "Fetch Test Event": the newest matching job, whatever the cursor says.
		if (this.getMode() === 'manual') {
			const answer = await apiRequest.call(this, 'GET', path, undefined, { ...qs, limit: 1 });
			const jobs = (answer.jobs as IDataObject[]) || [];
			return jobs.length ? [this.helpers.returnJsonArray(jobs)] : null;
		}

		const state = this.getWorkflowStaticData('node');
		if (!state.firstSeenAfter) {
			state.firstSeenAfter = new Date().toISOString();
			delete state.afterId;
			return null;
		}
		// Many jobs share one firstSeenAt (a board is written in one go), so the cursor is the pair of
		// the last job's firstSeenAt and its id; the API continues inside such a group with afterId.
		const query: IDataObject = { ...qs, firstSeenAfter: state.firstSeenAfter, limit: BATCH };
		if (state.afterId) query.afterId = state.afterId;
		const answer = await apiRequest.call(this, 'GET', path, undefined, query);
		const jobs = (answer.jobs as IDataObject[]) || [];
		if (!jobs.length) return null;
		const last = jobs[jobs.length - 1];
		state.firstSeenAfter = String(last.firstSeenAt);
		state.afterId = String(last.id);
		return [this.helpers.returnJsonArray(jobs)];
	}
}
