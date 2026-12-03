import {
	NodeApiError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type IHttpRequestOptions,
	type ILoadOptionsFunctions,
	type IPollFunctions,
	type JsonObject,
} from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

export const CREDENTIAL = 'myLebenslaufApi';

async function baseUrl(ctx: Context): Promise<string> {
	const credentials = await ctx.getCredentials(CREDENTIAL);
	const url = String(credentials.baseUrl || 'https://mylebenslauf.online').replace(/\/+$/, '');
	return `${url}/api/v1`;
}

/**
 * The API answers errors as `{ error: { code, message } }`. NodeApiError shows `message` and keeps
 * the code, so a workflow can branch on it (e.g. DOWNLOAD_LIMIT, PREMIUM_REQUIRED).
 */
function apiError(ctx: Context, error: JsonObject, itemIndex?: number): NodeApiError {
	// n8n's request helper throws axios errors: the answer's body is response.data (a Buffer when the
	// request asked for binary, as the PDF downloads do)
	const response = error.response as JsonObject | undefined;
	let body: unknown = response?.data ?? response?.body;
	if (
		body &&
		typeof body === 'object' &&
		!(body as { error?: unknown }).error &&
		'byteLength' in body
	) {
		try {
			body = JSON.parse(Buffer.from(body as ArrayBuffer).toString('utf8'));
		} catch {
			body = undefined;
		}
	}
	if (typeof body === 'string') {
		try {
			body = JSON.parse(body);
		} catch {
			body = undefined;
		}
	}
	const apiErr = (body as { error?: { code?: string; message?: string } } | undefined)?.error;
	const nodeError = new NodeApiError(ctx.getNode(), error, { itemIndex, message: apiErr?.message });
	// set afterwards: for a JSON body NodeApiError takes error.message as the description and then
	// drops it as a repeat of the message, which would lose the code
	if (apiErr?.code) nodeError.description = `Error code: ${apiErr.code}`;
	return nodeError;
}

export async function apiRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
	itemIndex?: number,
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		url: `${await baseUrl(this)}${path}`,
		json: true,
		headers: { Accept: 'application/json' },
	};
	if (body !== undefined) options.body = body;
	if (qs !== undefined) options.qs = qs;
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIAL,
			options,
		)) as IDataObject;
	} catch (error) {
		throw apiError(this, error as JsonObject, itemIndex);
	}
}

/** A PDF answer: the bytes plus the file name the API suggests. */
export async function apiDownload(
	this: IExecuteFunctions,
	method: IHttpRequestMethods,
	path: string,
	body: IDataObject | undefined,
	itemIndex: number,
): Promise<{ data: Buffer; fileName: string; headers: IDataObject }> {
	const options: IHttpRequestOptions = {
		method,
		url: `${await baseUrl(this)}${path}`,
		encoding: 'arraybuffer',
		returnFullResponse: true,
		headers: { Accept: 'application/pdf' },
	};
	if (body !== undefined) {
		options.body = body;
		options.json = true;
	}
	let response: { body: ArrayBuffer; headers: IDataObject };
	try {
		response = await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL, options);
	} catch (error) {
		throw apiError(this, error as JsonObject, itemIndex);
	}
	const disposition = String(response.headers['content-disposition'] || '');
	const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
	const plain = /filename="([^"]+)"/i.exec(disposition);
	const fileName = utf8 ? decodeURIComponent(utf8[1]) : plain ? plain[1] : 'document.pdf';
	return { data: Buffer.from(response.body), fileName, headers: response.headers };
}

/** Sends a file as the raw request body. */
export async function apiUpload(
	this: IExecuteFunctions,
	path: string,
	data: Buffer,
	itemIndex: number,
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method: 'POST',
		url: `${await baseUrl(this)}${path}`,
		body: data,
		headers: { 'Content-Type': 'application/pdf', Accept: 'application/json' },
		json: false,
	};
	try {
		const answer = await this.helpers.httpRequestWithAuthentication.call(this, CREDENTIAL, options);
		return (typeof answer === 'string' ? JSON.parse(answer) : answer) as IDataObject;
	} catch (error) {
		throw apiError(this, error as JsonObject, itemIndex);
	}
}

/** Job filters as the API names them, without the empty ones. */
export function jobQuery(filters: IDataObject): IDataObject {
	const qs: IDataObject = {};
	for (const key of ['query', 'place', 'country', 'workplace', 'workTime', 'postedWithinDays']) {
		const value = filters[key];
		if (value !== undefined && value !== null && value !== '' && value !== 0) qs[key] = value;
	}
	return qs;
}
