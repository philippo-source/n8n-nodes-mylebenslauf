/*
 * Tests for the built nodes (run `npm run build` first; `npm test` does both).
 *
 *   node test/node.test.js
 *
 * Static checks always run: the package is what n8n expects (no runtime dependencies, every file the
 * n8n block names exists, codex files, icons) and every resource/operation the UI offers is handled.
 *
 * Live checks call a real myLebenslauf API through the node code, with n8n's helpers emulated
 * (test/harness.js):
 *   - read-only, against any instance:  MYL_TEST_BASE=https://mylebenslauf.online MYL_TEST_KEY=myl_...
 *   - everything, including writes, PDFs, uploads, the trigger's cursor and Apply With AI: run
 *     `node test/n8n-node.js` in the myLebenslauf app's repository, which starts the API on a throwaway
 *     database and calls liveChecks() below with hooks into that database.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { NodeApiError, NodeOperationError } = require('n8n-workflow');
const { executeContext, pollContext, baseContext } = require('./harness');

const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

let passed = 0;
let failed = 0;
async function check(name, fn) {
	try {
		await fn();
		passed++;
		console.log('  ok  ' + name);
	} catch (e) {
		failed++;
		console.log(
			'  FAIL ' +
				name +
				'\n       ' +
				String((e && e.stack) || e)
					.split('\n')
					.slice(0, 6)
					.join('\n       '),
		);
	}
}

function load() {
	const { MyLebenslauf } = require(path.join(ROOT, 'dist/nodes/MyLebenslauf/MyLebenslauf.node.js'));
	const { MyLebenslaufTrigger } = require(
		path.join(ROOT, 'dist/nodes/MyLebenslaufTrigger/MyLebenslaufTrigger.node.js'),
	);
	const { MyLebenslaufApi } = require(
		path.join(ROOT, 'dist/credentials/MyLebenslaufApi.credentials.js'),
	);
	return {
		action: new MyLebenslauf(),
		trigger: new MyLebenslaufTrigger(),
		credential: new MyLebenslaufApi(),
	};
}

/** Every resource/operation pair the action node's UI offers. */
function offeredOperations(action) {
	const props = action.description.properties;
	const resources = props.find((p) => p.name === 'resource').options.map((o) => o.value);
	const pairs = [];
	for (const p of props.filter((x) => x.name === 'operation')) {
		for (const r of p.displayOptions.show.resource)
			for (const o of p.options) pairs.push([r, o.value]);
	}
	return { resources, pairs };
}

async function staticChecks() {
	console.log('package');
	await check('no runtime dependencies (a verified community node may have none)', () => {
		assert.deepStrictEqual(Object.keys(pkg.dependencies || {}), []);
		assert.ok(pkg.peerDependencies['n8n-workflow']);
	});
	await check('named and tagged the way n8n finds community nodes', () => {
		assert.ok(/^n8n-nodes-/.test(pkg.name));
		assert.ok(pkg.keywords.includes('n8n-community-node-package'));
		assert.strictEqual(pkg.license, 'MIT');
		assert.ok(pkg.author.email && pkg.repository.url);
	});
	await check('every file in the n8n block exists after the build', () => {
		for (const f of [...pkg.n8n.credentials, ...pkg.n8n.nodes])
			assert.ok(fs.existsSync(path.join(ROOT, f)), f);
	});
	await check('codex files and both icons exist', () => {
		for (const n of ['MyLebenslauf', 'MyLebenslaufTrigger']) {
			const codex = JSON.parse(
				fs.readFileSync(path.join(ROOT, 'nodes', n, n + '.node.json'), 'utf8'),
			);
			assert.ok(codex.categories.length && codex.resources.primaryDocumentation[0].url, n);
		}
		assert.ok(fs.existsSync(path.join(ROOT, 'icons/mylebenslauf.svg')));
		// One icon for both themes: white sheets with a black outline read on n8n's dark panel too
		// (the old dark variant, grey sheets, nearly vanished there). Its own file name also means a
		// browser that cached 0.1.0's dark icon (n8n serves icons with a long cache time) cannot keep it.
		for (const f of [
			'nodes/MyLebenslauf/MyLebenslauf.node.ts',
			'nodes/MyLebenslaufTrigger/MyLebenslaufTrigger.node.ts',
			'credentials/MyLebenslaufApi.credentials.ts',
		])
			assert.ok(!fs.readFileSync(path.join(ROOT, f), 'utf8').includes('.dark.svg'), f);
	});
	await check('README covers credentials, operations and compatibility', () => {
		const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
		for (const h of ['## Installation', '## Operations', '## Credentials', '## Compatibility'])
			assert.ok(readme.includes(h), h);
	});

	console.log('nodes');
	const { action, trigger, credential } = load();
	await check('the credential sends the key as a bearer token and tests it on /me', () => {
		assert.strictEqual(credential.name, 'myLebenslaufApi');
		assert.strictEqual(
			credential.authenticate.properties.headers.Authorization,
			'=Bearer {{$credentials.apiKey}}',
		);
		assert.ok(
			/\/api\/v1$/.test(credential.test.request.baseURL) && credential.test.request.url === '/me',
		);
		assert.strictEqual(
			credential.properties.find((p) => p.name === 'apiKey').typeOptions.password,
			true,
		);
	});
	await check(
		'every operation the UI offers is handled (none falls through to "not supported")',
		async () => {
			const { pairs } = offeredOperations(action);
			assert.ok(pairs.length >= 20, 'operations: ' + pairs.length);
			const source = fs.readFileSync(
				path.join(ROOT, 'nodes/MyLebenslauf/MyLebenslauf.node.ts'),
				'utf8',
			);
			for (const [r, o] of pairs) assert.ok(source.includes(`case '${r}.${o}'`), `${r}.${o}`);
		},
	);
	await check('every Get Many has Return All and Limit (n8n review, 2026-12)', () => {
		const props = action.description.properties;
		const { pairs } = offeredOperations(action);
		const shownFor = (p, r, o) =>
			p.displayOptions &&
			p.displayOptions.show &&
			(p.displayOptions.show.resource || []).includes(r) &&
			(p.displayOptions.show.operation || []).includes(o);
		const lists = pairs.filter(([, o]) => /^(getAll|getSaved|getJobs|search)$/.test(o));
		assert.ok(lists.length >= 5, 'lists: ' + lists.length);
		for (const [r, o] of lists)
			for (const name of ['returnAll', 'limit'])
				assert.ok(
					props.some((p) => p.name === name && shownFor(p, r, o)),
					`${r}.${o} has no ${name}`,
				);
	});
	await check(
		'optional fields live in collections, not at the top level (n8n review, 2026-12)',
		() => {
			for (const node of [action, trigger]) {
				const props = node.description.properties;
				for (const name of ['query', 'name', 'language'])
					assert.ok(!props.some((p) => p.name === name), `${node.description.name}: ${name}`);
				for (const filters of props.filter((p) => p.name === 'filters')) {
					assert.strictEqual(filters.type, 'collection');
					assert.ok(
						filters.options.some((o) => o.name === 'query'),
						'Search Words in Filters',
					);
				}
				assert.ok(props.some((p) => p.name === 'filters'));
			}
			const create = action.description.properties.find(
				(p) =>
					p.name === 'options' &&
					p.displayOptions.show.resource.includes('savedSearch') &&
					p.displayOptions.show.operation.includes('create'),
			);
			assert.ok(create && create.options.some((o) => o.name === 'name'), 'Name in Options');
		},
	);
	await check('the bundled workflows set only parameters the nodes declare', () => {
		// n8n drops a stored parameter the node does not declare before the node runs
		// (Workflow constructor -> NodeHelpers.getNodeParameters), without a word. A workflow that
		// still had Search Words at the top level would search for everything.
		const { NodeHelpers } = require('n8n-workflow');
		const byType = {
			'n8n-nodes-mylebenslauf.myLebenslauf': action,
			'n8n-nodes-mylebenslauf.myLebenslaufTool': action,
			'n8n-nodes-mylebenslauf.myLebenslaufTrigger': trigger,
		};
		const dir = path.join(ROOT, 'workflows');
		let nodes = 0;
		for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
			const wf = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
			for (const node of wf.nodes) {
				const type = byType[node.type];
				if (!type) {
					assert.ok(!/mylebenslauf/i.test(node.type), `${file}: unknown node type ${node.type}`);
					continue;
				}
				nodes++;
				const kept = NodeHelpers.getNodeParameters(
					type.description.properties,
					node.parameters,
					true,
					false,
					node,
					type.description,
				);
				// n8n adds these itself: the poll times of a polling trigger, the description of a tool
				const own = /Trigger$/.test(node.type)
					? ['pollTimes']
					: /Tool$/.test(node.type)
						? ['descriptionType', 'toolDescription']
						: [];
				for (const key of Object.keys(node.parameters))
					assert.ok(
						key in kept || own.includes(key),
						`${file} / ${node.name}: "${key}" is not a parameter of the node`,
					);
				for (const [name, value] of Object.entries(node.parameters))
					if (value && typeof value === 'object' && !Array.isArray(value) && name in kept)
						for (const key of Object.keys(value))
							assert.ok(
								key in (kept[name] || {}),
								`${file} / ${node.name}: "${name}.${key}" is not an option of the node`,
							);
			}
		}
		assert.ok(nodes >= 5, 'myLebenslauf nodes in the workflows: ' + nodes);
	});
	await check('both nodes use the same credential; the trigger polls', () => {
		assert.strictEqual(action.description.credentials[0].name, 'myLebenslaufApi');
		assert.strictEqual(trigger.description.credentials[0].name, 'myLebenslaufApi');
		assert.strictEqual(trigger.description.polling, true);
		assert.strictEqual(action.description.usableAsTool, true);
	});
}

/* ------------------------------------------------------------------ live */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isApiError = (e, code) =>
	e instanceof NodeApiError && String(e.description || '').includes(code);

async function runAction(action, credentials, params, opts) {
	const ctx = executeContext(credentials, params, opts);
	const [out] = await action.execute.call(ctx);
	return out;
}

async function expectApiError(fn, code) {
	try {
		await fn();
	} catch (e) {
		assert.ok(
			isApiError(e, code),
			`expected ${code}, got ${e && e.constructor.name}: ${e && e.message} / ${e && e.description}`,
		);
		assert.ok(
			!/status code/i.test(e.message),
			'shows the API message, not the HTTP status: ' + e.message,
		);
		return e;
	}
	throw new Error('expected an error ' + code);
}

/**
 * Read-only checks: safe against any account. `credentials` is { apiKey, baseUrl }.
 */
async function readOnlyChecks(credentials) {
	const { action, trigger, credential } = load();
	console.log('live (read-only) against ' + credentials.baseUrl);
	await check('Account > Get', async () => {
		const [item] = await runAction(action, credentials, { resource: 'account', operation: 'get' });
		assert.ok(item.json.email && item.json.accountType, JSON.stringify(item.json));
	});
	await check(
		'a wrong key is a NodeApiError with the API message and code UNAUTHORIZED',
		async () => {
			await expectApiError(
				() =>
					runAction(
						action,
						{ ...credentials, apiKey: 'myl_' + 'x'.repeat(40) },
						{ resource: 'account', operation: 'get' },
					),
				'UNAUTHORIZED',
			);
		},
	);
	await check('the credential test request answers 200', async () => {
		const url = credentials.baseUrl.replace(/\/+$/, '') + '/api/v1' + credential.test.request.url;
		const res = await fetch(url, { headers: { Authorization: 'Bearer ' + credentials.apiKey } });
		assert.strictEqual(res.status, 200);
	});
	await check('CV > Get returns the fields', async () => {
		const [item] = await runAction(action, credentials, { resource: 'cv', operation: 'get' });
		assert.ok(item.json && typeof item.json === 'object');
		assert.ok(!('user' in item.json) || typeof item.json.user === 'string');
	});
	await check('Job > Search honours the limit across pages', async () => {
		const out = await runAction(action, credentials, {
			resource: 'job',
			operation: 'search',
			filters: {},
			returnAll: false,
			limit: 3,
		});
		assert.ok(out.length <= 3);
		for (const item of out) assert.ok(item.json.id && item.json.title && item.json.url);
	});
	await check('Saved Search list loads as options', async () => {
		const options = await action.methods.loadOptions.getSavedSearches.call(
			baseContext(credentials, {}),
		);
		assert.ok(Array.isArray(options));
	});
	await check(
		'Trigger: "Fetch Test Event" returns at most one job and leaves the cursor alone',
		async () => {
			const staticData = {};
			const r = await trigger.poll.call(
				pollContext(credentials, { source: 'search', filters: {} }, { mode: 'manual', staticData }),
			);
			assert.ok(r === null || r[0].length === 1);
			assert.deepStrictEqual(staticData, {});
		},
	);
}

/**
 * Everything, against the throwaway API the app's `test/n8n-node.js` starts. `env`:
 *   credentials, premiumCredentials   two accounts (free with a CV; Premium with a CV)
 *   addJobs(n, firstSeenAt)           writes n open jobs into the board, returns their ids
 *   finishTask(id, { status, error, pdf })  stands in for the AI worker
 */
async function liveChecks(env) {
	await readOnlyChecks(env.credentials);
	const { action, trigger } = load();
	const free = env.credentials;
	const premium = env.premiumCredentials;
	console.log('live (writes)');

	await check(
		'CV > Update (list mode) writes allowed fields and reports refused ones',
		async () => {
			const [item] = await runAction(action, free, {
				resource: 'cv',
				operation: 'update',
				fieldsMode: 'list',
				fieldValues: {
					field: [
						{ name: 'job1Stellenbezeichnung', value: 'Product Manager' },
						{ name: 'user', value: 'x' },
					],
				},
			});
			assert.deepStrictEqual(item.json.updated, ['job1Stellenbezeichnung']);
			assert.ok(item.json.ignored.length === 1);
			const [cv] = await runAction(action, free, { resource: 'cv', operation: 'get' });
			assert.strictEqual(cv.json.job1Stellenbezeichnung, 'Product Manager');
		},
	);
	await check(
		'Cover Letter > Update (JSON mode), and invalid JSON input is a NodeOperationError',
		async () => {
			const [item] = await runAction(action, free, {
				resource: 'coverLetter',
				operation: 'update',
				fieldsMode: 'json',
				fieldsJson: '{"anschreibenBetreff":"Bewerbung"}',
			});
			assert.deepStrictEqual(item.json.updated, ['anschreibenBetreff']);
			await assert.rejects(
				() =>
					runAction(action, free, {
						resource: 'coverLetter',
						operation: 'update',
						fieldsMode: 'json',
						fieldsJson: '[1,2]',
					}),
				NodeOperationError,
			);
		},
	);
	await check('CV > Save Version', async () => {
		const [item] = await runAction(action, free, {
			resource: 'cv',
			operation: 'saveVersion',
			versionName: 'PM – Acme',
		});
		assert.strictEqual(item.json.saved, true);
		assert.strictEqual(item.json.part, 'cv');
	});
	await check('CV > Download PDF puts the PDF in binary, with the free quota left', async () => {
		const [item] = await runAction(action, free, {
			resource: 'cv',
			operation: 'downloadPdf',
			template: 'vorlage-business',
			binaryPropertyName: 'data',
		});
		assert.strictEqual(item.binary.data.mimeType, 'application/pdf');
		assert.ok(Buffer.from(item.binary.data.data, 'base64').toString().startsWith('%PDF'));
		assert.ok(/\.pdf$/.test(item.json.fileName), item.json.fileName);
		assert.strictEqual(typeof item.json.freeDownloadsLeft, 'number');
	});
	await check('CV > Get Download Link: a link that serves the PDF, opened twice', async () => {
		// The Premium account: the free one's quota is counted on by the checks below.
		const [item] = await runAction(action, premium, {
			resource: 'cv',
			operation: 'getDownloadLink',
			template: 'vorlage-business',
		});
		assert.ok(/\/mcp\/download\/[0-9a-f-]{36}\/.+\.pdf$/.test(item.json.url), item.json.url);
		assert.ok(Date.parse(item.json.expiresAt) > Date.now());
		// The link names the production host; the throwaway server answers the same path.
		const local = premium.baseUrl.replace(/\/+$/, '') + new URL(item.json.url).pathname;
		for (let n = 0; n < 2; n++) {
			const res = await fetch(local);
			assert.strictEqual(res.status, 200);
			assert.ok(
				Buffer.from(await res.arrayBuffer())
					.toString()
					.startsWith('%PDF'),
			);
		}
	});
	await check(
		"Application > Download PDF is Premium only: the binary request's error still carries the API code",
		async () => {
			await expectApiError(
				() =>
					runAction(action, free, {
						resource: 'application',
						operation: 'downloadPdf',
						options: {},
						binaryPropertyName: 'data',
					}),
				'PREMIUM_REQUIRED',
			);
		},
	);
	await check('Continue On Fail turns an error into an item instead of stopping', async () => {
		const out = await runAction(
			action,
			free,
			{
				resource: 'application',
				operation: 'downloadPdf',
				options: {},
				binaryPropertyName: 'data',
			},
			{ continueOnFail: true },
		);
		assert.ok(out[0].json.error);
	});

	let attachmentId;
	await check('Attachment > Upload from a binary item, then Get Many lists it', async () => {
		const pdf = Buffer.from('%PDF-1.4\n% attachment\n%%EOF\n');
		const items = [
			{
				json: {},
				binary: {
					data: {
						data: pdf.toString('base64'),
						mimeType: 'application/pdf',
						fileName: 'zeugnis.pdf',
					},
				},
			},
		];
		const [item] = await runAction(
			action,
			premium,
			{ resource: 'attachment', operation: 'upload', binaryPropertyName: 'data' },
			{ items },
		);
		attachmentId = item.json.id;
		assert.ok(attachmentId);
		const list = await runAction(action, premium, {
			resource: 'attachment',
			operation: 'getAll',
			returnAll: true,
		});
		assert.ok(list.some((x) => x.json.id === attachmentId));
		const cut = await runAction(action, premium, {
			resource: 'attachment',
			operation: 'getAll',
			returnAll: false,
			limit: 1,
		});
		assert.strictEqual(cut.length, 1);
	});
	await check('Attachment > Upload without the binary property is a clear error', async () => {
		await assert.rejects(
			() =>
				runAction(action, premium, {
					resource: 'attachment',
					operation: 'upload',
					binaryPropertyName: 'nope',
				}),
			/No binary data/,
		);
	});
	await check('Application > Download PDF for Premium, with the attachment', async () => {
		const [item] = await runAction(action, premium, {
			resource: 'application',
			operation: 'downloadPdf',
			options: { attachments: attachmentId },
			binaryPropertyName: 'data',
		});
		assert.ok(Buffer.from(item.binary.data.data, 'base64').toString().startsWith('%PDF'));
	});
	await check('Attachment > Delete', async () => {
		const [item] = await runAction(action, premium, {
			resource: 'attachment',
			operation: 'delete',
			attachmentId,
		});
		assert.strictEqual(item.json.deleted, true);
		assert.strictEqual(
			(await runAction(action, premium, { resource: 'attachment', operation: 'getAll' })).length,
			0,
		);
	});

	const [jobId] = await env.addJobs(1, new Date(Date.now() - 3600e3));
	await check('Job > Save, Get Many Saved, Remove From Saved', async () => {
		await runAction(action, free, { resource: 'job', operation: 'save', jobId });
		const saved = await runAction(action, free, {
			resource: 'job',
			operation: 'getSaved',
			returnAll: true,
		});
		assert.ok(saved.some((x) => x.json.id === jobId));
		await runAction(action, free, { resource: 'job', operation: 'unsave', jobId });
		assert.ok(
			!(
				await runAction(action, free, { resource: 'job', operation: 'getSaved', returnAll: true })
			).some((x) => x.json.id === jobId),
		);
	});

	let searchId;
	await check(
		'Saved Search > Create, Get Many, Get Jobs, Delete; the options list names it',
		async () => {
			const [created] = await runAction(action, free, {
				resource: 'savedSearch',
				operation: 'create',
				options: { name: 'Berlin' },
				filters: { place: 'berlin' },
			});
			searchId = created.json.id;
			assert.ok(searchId);
			const all = await runAction(action, free, {
				resource: 'savedSearch',
				operation: 'getAll',
				returnAll: true,
			});
			assert.ok(all.some((x) => x.json.id === searchId));
			// a second search, so that Limit has something to cut
			await runAction(action, free, {
				resource: 'savedSearch',
				operation: 'create',
				filters: { query: 'product manager', country: 'DE' },
			});
			const two = await runAction(action, free, {
				resource: 'savedSearch',
				operation: 'getAll',
				returnAll: true,
			});
			assert.strictEqual(two.length, all.length + 1);
			assert.ok(
				two.some((x) => x.json.filters && x.json.filters.query === 'product manager'),
				'Search Words from the Filters collection are stored: ' +
					JSON.stringify(two.map((x) => x.json.filters)),
			);
			const cut = await runAction(action, free, {
				resource: 'savedSearch',
				operation: 'getAll',
				returnAll: false,
				limit: 1,
			});
			assert.strictEqual(cut.length, 1);
			const options = await action.methods.loadOptions.getSavedSearches.call(baseContext(free, {}));
			assert.ok(options.some((o) => o.value === searchId && o.name === 'Berlin'));
			const jobs = await runAction(action, free, {
				resource: 'savedSearch',
				operation: 'getJobs',
				savedSearchId: searchId,
				returnAll: false,
				limit: 5,
			});
			assert.ok(jobs.length >= 1);
		},
	);

	await check(
		'Trigger: first activation only sets the cursor; later polls return new jobs once each, across a tie of 130',
		async () => {
			const staticData = {};
			const params = { source: 'search', filters: {} };
			assert.strictEqual(await trigger.poll.call(pollContext(free, params, { staticData })), null);
			assert.ok(staticData.firstSeenAfter);
			assert.strictEqual(
				await trigger.poll.call(pollContext(free, params, { staticData })),
				null,
				'nothing new yet',
			);
			// one board read: 130 jobs with the same firstSeenAt, more than one poll's batch of 100
			await sleep(10);
			const added = await env.addJobs(130, new Date());
			const seen = [];
			for (let i = 0; i < 5; i++) {
				const r = await trigger.poll.call(pollContext(free, params, { staticData }));
				if (!r) break;
				seen.push(...r[0].map((x) => x.json.id));
			}
			assert.strictEqual(seen.length, 130);
			assert.deepStrictEqual(new Set(seen), new Set(added));
		},
	);
	await check('Trigger on a saved search uses the same cursor', async () => {
		const staticData = {};
		const params = { source: 'savedSearch', savedSearchId: searchId };
		assert.strictEqual(await trigger.poll.call(pollContext(free, params, { staticData })), null);
		await sleep(10);
		const added = await env.addJobs(2, new Date());
		const r = await trigger.poll.call(pollContext(free, params, { staticData }));
		assert.deepStrictEqual(r[0].map((x) => x.json.id).sort(), [...added].sort());
		await runAction(action, free, {
			resource: 'savedSearch',
			operation: 'delete',
			savedSearchId: searchId,
		});
	});

	await check('Search Words inside Filters reach the API (search and trigger)', async () => {
		const search = (query) =>
			runAction(action, free, {
				resource: 'job',
				operation: 'search',
				filters: { query },
				returnAll: false,
				limit: 5,
			});
		assert.ok((await search('product manager')).length >= 1);
		assert.strictEqual((await search('zzzqqq-no-such-job')).length, 0);
		const poll = (query) =>
			trigger.poll.call(
				pollContext(
					free,
					{ source: 'search', filters: { query } },
					{ mode: 'manual', staticData: {} },
				),
			);
		assert.ok(await poll('product manager'));
		assert.strictEqual(await poll('zzzqqq-no-such-job'), null);
	});
	await check('Job > Search with Return All follows every page inside the node', async () => {
		const all = await runAction(action, free, {
			resource: 'job',
			operation: 'search',
			filters: {},
			returnAll: true,
		});
		assert.ok(all.length > 50, 'more than one page of 50: ' + all.length);
		assert.strictEqual(new Set(all.map((x) => x.json.id)).size, all.length, 'no job twice');
	});
	await check(
		'the daily job cap: Return All returns what it got, the next search fails with JOB_QUOTA',
		async () => {
			// the API runs in this process (test/n8n-node.js), so its cap can be lowered here
			const before = process.env.API_JOBS_PER_DAY;
			process.env.API_JOBS_PER_DAY = '70';
			try {
				const got = await runAction(action, premium, {
					resource: 'job',
					operation: 'search',
					filters: {},
					returnAll: true,
				});
				assert.strictEqual(got.length, 70);
				await expectApiError(
					() =>
						runAction(action, premium, {
							resource: 'job',
							operation: 'search',
							filters: {},
							returnAll: false,
							limit: 5,
						}),
					'JOB_QUOTA',
				);
			} finally {
				if (before === undefined) delete process.env.API_JOBS_PER_DAY;
				else process.env.API_JOBS_PER_DAY = before;
			}
		},
	);

	await check('Job > Apply With AI is Premium only', async () => {
		await expectApiError(
			() =>
				runAction(action, free, {
					resource: 'job',
					operation: 'applyWithAi',
					jobId,
					options: { language: 'de' },
					waitForCompletion: false,
				}),
			'PREMIUM_REQUIRED',
		);
	});
	let taskId;
	await check(
		'Job > Apply With AI without waiting returns the queued task; AI Application > Get reads it',
		async () => {
			const [item] = await runAction(action, premium, {
				resource: 'job',
				operation: 'applyWithAi',
				jobId,
				options: { language: 'en' },
				waitForCompletion: false,
			});
			taskId = item.json.id;
			assert.strictEqual(item.json.status, 'queued');
			const [again] = await runAction(action, premium, {
				resource: 'aiApplication',
				operation: 'get',
				taskId,
			});
			assert.strictEqual(again.json.id, taskId);
			await expectApiError(
				() =>
					runAction(action, premium, {
						resource: 'aiApplication',
						operation: 'downloadPdf',
						taskId,
						binaryPropertyName: 'data',
					}),
				'NO_PDF',
			);
		},
	);
	await check('Job > Apply With AI waiting: polls until done and returns the PDF', async () => {
		setTimeout(
			() => env.finishTask(taskId, { status: 'done', pdf: Buffer.from('%PDF-1.4\n% ai\n%%EOF\n') }),
			1500,
		);
		const [item] = await runAction(action, premium, {
			resource: 'job',
			operation: 'applyWithAi',
			jobId,
			options: { language: 'en' },
			waitForCompletion: true,
			binaryPropertyName: 'data',
		});
		assert.strictEqual(item.json.status, 'done');
		assert.ok(Buffer.from(item.binary.data.data, 'base64').toString().startsWith('%PDF'));
		const [pdf] = await runAction(action, premium, {
			resource: 'aiApplication',
			operation: 'downloadPdf',
			taskId,
			binaryPropertyName: 'file',
		});
		assert.ok(pdf.binary.file);
	});
	await check('a failed AI run is a NodeOperationError naming the reason', async () => {
		const [otherJob] = await env.addJobs(1, new Date());
		const [item] = await runAction(action, premium, {
			resource: 'job',
			operation: 'applyWithAi',
			jobId: otherJob,
			options: { language: 'de' },
			waitForCompletion: false,
		});
		setTimeout(() => env.finishTask(item.json.id, { status: 'failed', error: 'NO_AD' }), 1500);
		await assert.rejects(
			() =>
				runAction(action, premium, {
					resource: 'job',
					operation: 'applyWithAi',
					jobId: otherJob,
					options: { language: 'de' },
					waitForCompletion: true,
					binaryPropertyName: 'data',
				}),
			(e) => e instanceof NodeOperationError && /NO_AD/.test(e.message),
		);
	});
	await check('an unknown task is a 404 NOT_FOUND', async () => {
		await expectApiError(
			() =>
				runAction(action, premium, {
					resource: 'aiApplication',
					operation: 'get',
					taskId: '0123456789abcdef01234567',
				}),
			'NOT_FOUND',
		);
	});
}

function summary() {
	console.log(`\n${passed} passed, ${failed} failed`);
	return failed;
}

module.exports = { staticChecks, readOnlyChecks, liveChecks, summary };

if (require.main === module) {
	(async () => {
		await staticChecks();
		if (process.env.MYL_TEST_BASE && process.env.MYL_TEST_KEY) {
			await readOnlyChecks({
				baseUrl: process.env.MYL_TEST_BASE,
				apiKey: process.env.MYL_TEST_KEY,
			});
		} else {
			console.log(
				'  SKIP live checks: set MYL_TEST_BASE and MYL_TEST_KEY, or run test/n8n-node.js in the app repository',
			);
		}
		process.exit(summary() ? 1 : 0);
	})().catch((e) => {
		console.error(e);
		process.exit(1);
	});
}
