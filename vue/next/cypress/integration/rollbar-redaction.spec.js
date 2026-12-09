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
