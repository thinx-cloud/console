// Rollbar redaction oracle (OBS-01, T-03-09, ROADMAP SC5), rebuilt from SPIKE-02 at browser level.
// 03-03 proved the scrub contract in Node (tests/unit/rollbar-config.mjs, Rollbar's own scrub());
// this spec proves the LIVE plugin: the real Rollbar client, the real Vue errorHandler, a real
// serialized request body.
//
// Fixture: contract/index.html (dev server only). The Rollbar access token is a dummy built at
// runtime below and handed to the page through window; it is never a literal in the repo and is
// never logged. api.rollbar.com is stubbed, so nothing leaves the machine.
//
// Method: 15 sentinels (distinct, recognisable values) go through the plugin
//   8 top-level scrub fields, 3 nested, 1 mixed-case key, 1 typed-input value, 1 `?token=` on the
//   page URL, 1 `?token=` on a fetch URL.
// A sentinel that survives into the serialized body is a leak. Three near-miss field names that
// are NOT scrub fields must survive (the scrub is exact, not a substring match). A negative control
// (same config, every scrub switch off) must leak ALL 15, which proves the absence assertions are
// not vacuous.

const ITEM_URL = 'https://api.rollbar.com/api/1/item/';
const STUB_OK = { statusCode: 200, body: { err: 0, result: { uuid: 'stubbed' } } };

// A 32-hex dummy token (passes the plugin's token guard), built at runtime so secret scanners
// and grep find no hex literal here.
const dummyToken = () => 'ab'.repeat(16);

const SEED = 'Q7';
const sentinel = (name) => `SENT_${name}_${SEED}`;

// name -> value, in the order of the report below.
const SENTINEL_NAMES = [
  'token', 'jwt', 'api_key', 'apikey', 'authorization', 'owner_api_key', 'refresh_token', 'session_key',
  'nested_token', 'nested_deep_jwt', 'nested_deep_api_key',
  'Token_upper',
  'typed_input',
  'page_query',
  'fetch_query',
];
const NEAR_MISS_NAMES = ['near_access_token_x', 'near_token_x', 'near_x_token'];

function buildSentinels() {
  const values = {};
  SENTINEL_NAMES.concat(NEAR_MISS_NAMES).forEach((name) => {
    values[name] = sentinel(name);
  });
  return values;
}

// The request body as the text Rollbar sent (Cypress hands a JSON body over parsed).
const serialize = (request) => (typeof request.body === 'string' ? request.body : JSON.stringify(request.body));

// ---- Payload SHAPE helpers (07-02, D-03a) ----------------------------------------------------
// The absence checks above prove a secret string is gone. The helpers below prove what REPLACED
// it: a fixed placeholder that reveals neither the auth scheme nor the secret length, and URLs
// that lose only their token param. The config-level equivalent of the URL part lives in
// tests/unit/rollbar-config.mjs (Rollbar's own scrub(), in Node); this is the same contract on the
// real browser client's serialized body.
const parseBody = (request) => (typeof request.body === 'string' ? JSON.parse(request.body) : request.body);

// Every value stored under `key`, at any depth (the item nests custom data under body.message.extra
// and telemetry under body.telemetry, so the spec does not hardcode Rollbar's layout).
function valuesForKey(node, key, out = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => valuesForKey(child, key, out));
  } else if (node && typeof node === 'object') {
    Object.keys(node).forEach((k) => {
      if (k === key) out.push(node[k]);
      valuesForKey(node[k], key, out);
    });
  }
  return out;
}

// Every value of `key` (Rollbar mirrors the custom data into body.message.extra AND custom, so a
// scrubbed field appears twice); there must be at least one and all must be the SAME value.
function sameValue(node, key) {
  const found = valuesForKey(node, key);
  expect(found.length, `at least one "${key}" in the payload`).to.be.greaterThan(0);
  found.forEach((v) => expect(v, `every "${key}" carries the same value`).to.deep.equal(found[0]));
  return found[0];
}

// The placeholder Rollbar actually used, read from a plain scrubbed field ("token" is a scrub field
// and is not an auth header), so no Rollbar internals are hardcoded here.
const placeholderOf = (payload) => sameValue(payload, 'token');

// The message of the assertion a shape check trips on ('' when it does not trip at all).
function breachOf(check) {
  try {
    check();
  } catch (e) {
    return String(e && e.message);
  }
  return '';
}

// The shape contract for one scrubbed `authorization`. Throws (chai) on any breach, so the negative
// control can prove it is not vacuous by expecting it to throw when the scrub is off.
function assertAuthorizationMasked(request, secret) {
  const body = serialize(request);
  const payload = parseBody(request);
  const mask = placeholderOf(payload);
  expect(mask, 'a placeholder is present').to.be.a('string').and.have.length.greaterThan(0);
  expect(mask, 'placeholder carries no word characters (no partial reveal)').to.match(/^[^A-Za-z0-9]+$/);
  expect(sameValue(payload, 'authorization'), 'authorization is exactly the fixed placeholder').to.equal(mask);
  // The scheme prefix does not survive anywhere, not even as a "Bearer ****" shape.
  expect(body.includes('Bearer'), 'auth scheme survived').to.equal(false);
  // No fragment of the secret survives: the whole value, its tail and its head.
  const tail = secret.slice(-6);
  const head = secret.replace(/^Bearer /, '').slice(0, 6);
  expect(body.includes(secret), 'whole secret survived').to.equal(false);
  expect(body.includes(tail), 'secret tail survived').to.equal(false);
  expect(body.includes(head), 'secret head survived').to.equal(false);
  // The mask is not a per-character redaction: its length is neither the secret's nor its body's.
  expect(mask.length, 'mask length correlates with the secret length').to.not.equal(secret.length);
  expect(mask.length, 'mask length correlates with the token length').to.not.equal(secret.length - 'Bearer '.length);
  return mask;
}

// The shape contract for one scrubbed URL string: non-secret params verbatim, only token masked.
function assertUrlTokenMaskedOnly(url, mask, secret, label) {
  expect(url, `${label} is a string`).to.be.a('string');
  expect(url.includes(secret), `${label}: token value survived`).to.equal(false);
  const params = new URL(url, 'http://placeholder.invalid').searchParams;
  expect(params.get('token'), `${label}: token param is exactly the placeholder`).to.equal(mask);
  expect(params.get('page'), `${label}: page=2 verbatim`).to.equal('2');
  expect(params.get('keep'), `${label}: keep=1 verbatim`).to.equal('1');
  expect(Array.from(params.keys()).sort(), `${label}: no param added or dropped`).to.deep.equal(['keep', 'page', 'token']);
}

describe('Rollbar redaction oracle (Vue 3)', function() {

  beforeEach(function() {
    cy.viewport(1536, 754);
    cy.intercept('POST', ITEM_URL, STUB_OK).as('rollbarItem');
    cy.intercept('GET', '**/contract-ping**', { statusCode: 200, body: 'pong' }).as('ping');
  });

  function visitHarness(values, extraQuery = '') {
    cy.visit(`/contract/index.html?token=${values.page_query}${extraQuery}#/`, {
      onBeforeLoad(win) {
        win.__HARNESS_ROLLBAR_TOKEN = dummyToken();
      },
    });
    cy.get('[data-cy=home]').should('exist');
  }

  // Type into an input (telemetry sees the value), fetch a URL carrying a token, then report one
  // error carrying every other sentinel. Resolves with the one serialized request body.
  function reportAll(values) {
    cy.get('[data-cy=typed-input]').type(values.typed_input);
    cy.window().then((win) => win.__harness.fetchWithQuery(`/contract-ping?token=${values.fetch_query}`));
    cy.wait('@ping');
    cy.window().then((win) => {
      win.__harness.reportSentinels({
        token: values.token,
        jwt: values.jwt,
        api_key: values.api_key,
        apikey: values.apikey,
        authorization: values.authorization,
        owner_api_key: values.owner_api_key,
        refresh_token: values.refresh_token,
        session_key: values.session_key,
        nested_token: values.nested_token,
        nested_deep_jwt: values.nested_deep_jwt,
        nested_deep_api_key: values.nested_deep_api_key,
        Token_upper: values.Token_upper,
        near_access_token_x: values.near_access_token_x,
        near_token_x: values.near_token_x,
        near_x_token: values.near_x_token,
      });
    });
    return cy.wait('@rollbarItem').then(({ request }) => serialize(request));
  }

  describe('the live plugin', function() {

    it('Should scrub all 15 sentinels from the serialized body and keep the 3 near-misses', function() {
      const values = buildSentinels();
      visitHarness(values);
      reportAll(values).then((body) => {
        // The probe really reached Rollbar and went through the scrubber (a placeholder is there).
        expect(body, 'probe message present').to.include('redaction probe');
        expect(body, 'redaction placeholder present').to.include('********');
        SENTINEL_NAMES.forEach((name) => {
          expect(body.includes(values[name]), `sentinel ${name} leaked`).to.equal(false);
        });
        NEAR_MISS_NAMES.forEach((name) => {
          expect(body.includes(values[name]), `near-miss ${name} must survive`).to.equal(true);
        });
      });
    });

    it('Should scrub the page URL and fetch URL query tokens, not just object fields', function() {
      const values = buildSentinels();
      visitHarness(values);
      reportAll(values).then((body) => {
        expect(body).to.include('contract-ping');
        expect(body.includes(values.page_query), 'page ?token= leaked').to.equal(false);
        expect(body.includes(values.fetch_query), 'fetch ?token= leaked').to.equal(false);
      });
    });

    it('Should hand the dummy token to the page through window, never through the page URL', function() {
      const values = buildSentinels();
      visitHarness(values);
      cy.location('href').then((href) => {
        expect(href.includes(dummyToken()), 'access token in the page URL').to.equal(false);
      });
    });

  });

  describe('the scrubbed payload SHAPE (D-03a)', function() {

    // Two authorization secrets of very different length, both with the "Bearer " scheme. Built from
    // sentinel names, never a real credential.
    const SHORT_AUTH = 'Bearer SENT_a_Q7';
    const LONG_AUTH = 'Bearer ' + 'SENT_authorization_long_Q7_'.repeat(5) + 'END_Q7';

    it('Should mask authorization to the fixed placeholder, with no Bearer scheme and no partial reveal', function() {
      const values = buildSentinels();
      visitHarness(values);
      cy.window().then((win) => win.__harness.rollbar.error('shape probe auth', {
        token: values.token,
        authorization: LONG_AUTH,
      }));
      cy.wait('@rollbarItem').then(({ request }) => {
        assertAuthorizationMasked(request, LONG_AUTH);
      });
    });

    it('Should mask a short and a long authorization to the same value (no length correlation)', function() {
      const values = buildSentinels();
      visitHarness(values);
      cy.window().then((win) => win.__harness.rollbar.error('shape probe short', {
        token: values.token,
        authorization: SHORT_AUTH,
      }));
      cy.wait('@rollbarItem').then(({ request }) => {
        const shortMask = assertAuthorizationMasked(request, SHORT_AUTH);
        cy.window().then((win) => win.__harness.rollbar.error('shape probe long', {
          token: values.token,
          authorization: LONG_AUTH,
        }));
        cy.wait('@rollbarItem').then(({ request: second }) => {
          const longMask = assertAuthorizationMasked(second, LONG_AUTH);
          expect(longMask, 'masked values are byte-identical across secret lengths').to.equal(shortMask);
          expect(LONG_AUTH.length, 'the two secrets really differ in length').to.be.greaterThan(SHORT_AUTH.length * 5);
        });
      });
    });

    it('Should keep non-secret query params on the page URL and the fetch URL, masking only token', function() {
      const values = buildSentinels();
      visitHarness(values, '&page=2&keep=1');
      cy.window().then((win) => win.__harness.fetchWithQuery(`/contract-ping?token=${values.fetch_query}&page=2&keep=1`));
      cy.wait('@ping');
      cy.window().then((win) => win.__harness.rollbar.error('shape probe url', {
        token: values.token,
        authorization: LONG_AUTH,
      }));
      cy.wait('@rollbarItem').then(({ request }) => {
        const payload = parseBody(request);
        const mask = placeholderOf(payload);
        // The page URL as the request context of the item.
        assertUrlTokenMaskedOnly(payload.data.request.url, mask, values.page_query, 'request.url');
        // The fetch URL as recorded by network telemetry.
        const fetched = valuesForKey(payload, 'url').filter((u) => typeof u === 'string' && u.includes('contract-ping'));
        expect(fetched.length, 'the fetch URL reached telemetry').to.be.greaterThan(0);
        fetched.forEach((u) => assertUrlTokenMaskedOnly(u, mask, values.fetch_query, 'telemetry url'));
        // A non-secret value must also survive as plain text next to the masked token.
        expect(serialize(request).includes('page=2'), 'page=2 in the serialized body').to.equal(true);
      });
    });

  });

  describe('negative control (every scrub switch off)', function() {

    it('Should leak all 15 sentinels, so the absence assertions mean something', function() {
      const values = buildSentinels();
      visitHarness(values, '&control=1');
      reportAll(values).then((body) => {
        SENTINEL_NAMES.forEach((name) => {
          expect(body.includes(values[name]), `control must leak ${name}`).to.equal(true);
        });
        NEAR_MISS_NAMES.forEach((name) => {
          expect(body.includes(values[name]), `near-miss ${name}`).to.equal(true);
        });
      });
    });

    it('Should fail the payload-shape assertions when the scrub is off, so they are not vacuous', function() {
      const values = buildSentinels();
      const LEAKY_AUTH = 'Bearer SENT_authorization_ctrl_Q7';
      visitHarness(values, '&control=1&page=2&keep=1');
      cy.window().then((win) => win.__harness.rollbar.error('shape control', {
        token: values.token,
        authorization: LEAKY_AUTH,
      }));
      cy.wait('@rollbarItem').then(({ request }) => {
        expect(breachOf(() => assertAuthorizationMasked(request, LEAKY_AUTH)),
          'authorization shape check must trip').to.match(/placeholder/);
        const payload = parseBody(request);
        expect(breachOf(() => assertUrlTokenMaskedOnly(payload.data.request.url, '********', values.page_query, 'request.url')),
          'url shape check must trip').to.match(/token value survived/);
      });
    });

  });

  describe('a component error', function() {

    it('Should reach Rollbar through the Vue errorHandler with vueInfo', function() {
      const values = buildSentinels();
      visitHarness(values);
      cy.get('[data-cy=boom-open]').click();
      cy.wait('@rollbarItem').then(({ request }) => {
        const body = serialize(request);
        expect(body, 'the thrown message').to.include('harness component error');
        expect(body, 'the vueInfo field').to.include('vueInfo');
        expect(body, 'the lifecycle hook Vue reports').to.include('mounted hook');
        expect(body, 'the component name').to.include('BoomComponent');
        expect(body.includes(values.page_query), 'page ?token= leaked').to.equal(false);
      });
    });

  });

});
