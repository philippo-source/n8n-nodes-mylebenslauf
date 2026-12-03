/*
 * Runs the built nodes (dist/) outside n8n: a stand-in for the parts of IExecuteFunctions /
 * IPollFunctions / ILoadOptionsFunctions the nodes use, with HTTP done by fetch. Errors are thrown the
 * way n8n's request helper throws them (axios-like: `response.status`, `response.data`), so the
 * nodes' error handling is exercised as in n8n.
 */
const { NodeOperationError } = require('n8n-workflow');

function makeHttp(credentials) {
	return async function httpRequestWithAuthentication(name, options) {
		if (name !== 'myLebenslaufApi') throw new Error('unexpected credential ' + name);
		const url = new URL(options.url);
		for (const [k, v] of Object.entries(options.qs || {}))
			if (v !== undefined) url.searchParams.set(k, String(v));
		const headers = { ...(options.headers || {}), Authorization: 'Bearer ' + credentials.apiKey };
		let body;
		if (Buffer.isBuffer(options.body)) body = options.body;
		else if (options.body !== undefined) {
			body = JSON.stringify(options.body);
			headers['Content-Type'] = headers['Content-Type'] || 'application/json';
		}
		const res = await fetch(url, { method: options.method || 'GET', headers, body });
		const buf = Buffer.from(await res.arrayBuffer());
		const resHeaders = Object.fromEntries(res.headers.entries());
		const parse = () => {
			try {
				return JSON.parse(buf.toString('utf8'));
			} catch {
				return buf.toString('utf8');
			}
		};
		if (!res.ok) {
			const err = new Error(`Request failed with status code ${res.status}`);
			err.isAxiosError = true;
			err.response = {
				status: res.status,
				data: options.encoding === 'arraybuffer' ? buf : parse(),
				headers: resHeaders,
			};
			throw err;
		}
		const data =
			options.encoding === 'arraybuffer'
				? buf
				: options.json === false
					? buf.toString('utf8')
					: parse();
		return options.returnFullResponse
			? { body: data, headers: resHeaders, statusCode: res.status }
			: data;
	};
}

function getter(params) {
	return (name, _index, fallback) => {
		let value = params;
		for (const part of name.split('.')) value = value == null ? undefined : value[part];
		if (value === undefined) {
			if (fallback !== undefined) return fallback;
			throw new Error('missing parameter ' + name);
		}
		return value;
	};
}

const node = {
	name: 'myLebenslauf',
	type: 'test',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

function baseContext(credentials, params) {
	return {
		getNode: () => node,
		getCredentials: async () => credentials,
		getNodeParameter: getter(params),
		helpers: { httpRequestWithAuthentication: makeHttp(credentials) },
	};
}

function executeContext(
	credentials,
	params,
	{ items = [{ json: {} }], continueOnFail = false } = {},
) {
	const ctx = baseContext(credentials, params);
	ctx.getInputData = () => items;
	ctx.continueOnFail = () => continueOnFail;
	Object.assign(ctx.helpers, {
		prepareBinaryData: async (data, fileName, mimeType) => ({
			data: data.toString('base64'),
			fileName,
			mimeType,
			fileSize: String(data.length),
		}),
		assertBinaryData: (i, prop) => {
			const b = items[i].binary && items[i].binary[prop];
			if (!b) throw new NodeOperationError(node, `No binary data in field "${prop}"`);
			return b;
		},
		getBinaryDataBuffer: async (i, prop) => Buffer.from(items[i].binary[prop].data, 'base64'),
	});
	for (const k of Object.keys(ctx.helpers))
		if (typeof ctx.helpers[k] === 'function') ctx.helpers[k] = ctx.helpers[k].bind(ctx);
	return ctx;
}

function pollContext(credentials, params, { mode = 'trigger', staticData = {} } = {}) {
	const ctx = baseContext(credentials, params);
	ctx.getMode = () => mode;
	ctx.getWorkflowStaticData = () => staticData;
	ctx.helpers.returnJsonArray = (list) => list.map((json) => ({ json }));
	ctx.helpers.httpRequestWithAuthentication = ctx.helpers.httpRequestWithAuthentication.bind(ctx);
	return ctx;
}

module.exports = { executeContext, pollContext, baseContext };
