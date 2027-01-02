import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { BlackboardEmulator, type RunningBlackboardEmulator } from '../src/emulator/server';
import { BlackboardApiError } from '../src/errors';
import { BlackboardRestClient, collectPagedResults, parseRestException } from '../src/rest';
import type { FetchLike, PagedResults, PagingParams } from '../src/types';
import { readFixtureJson } from './helpers';

interface OAuthMissingFixture {
  status: number;
  message: string;
  extraInfo: string;
}

interface ApiUnauthorizedFixture {
  status: number;
  message: string;
}

const oauthMissingFixture = await readFixtureJson<OAuthMissingFixture>('oauth-missing-authorization.json');
const apiUnauthorizedFixture = await readFixtureJson<ApiUnauthorizedFixture>('api-unauthorized.json');
const tokenSuccessFixture = await readFixtureJson<{ access_token: string; token_type: string; expires_in: number }>(
  'oauth-token-success.json',
);

let emulator: BlackboardEmulator;
let running: RunningBlackboardEmulator;
let baseUrl: string;
let apiKey: string;
let apiSecret: string;

beforeAll(() => {
  emulator = new BlackboardEmulator();
  running = emulator.start({ port: 0 });
  baseUrl = running.url;
  apiKey = emulator.store.apiKey;
  apiSecret = emulator.store.apiSecret;
});

afterAll(() => {
  emulator.close();
});

function newRest(fetchImpl?: FetchLike, options: { key?: string; secret?: string } = {}): BlackboardRestClient {
  return new BlackboardRestClient({ allowWrites: true,
    baseUrl,
    key: options.key ?? apiKey,
    secret: options.secret ?? apiSecret,
    fetch: fetchImpl,
  });
}

function inputUrl(input: string | URL | Request): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

describe('BlackboardRestClient OAuth token flow', () => {
  test('sends a Basic-auth token request with query grant_type and caches the bearer token', async () => {
    const requests: Array<{
      url: string;
      method: string;
      authorization: string | null;
      contentType: string | null;
      body: string | null;
    }> = [];

    const spyFetch: FetchLike = async (input, init) => {
      const headers = new Headers(init?.headers);
      requests.push({
        url: inputUrl(input),
        method: init?.method ?? 'GET',
        authorization: headers.get('authorization'),
        contentType: headers.get('content-type'),
        body: typeof init?.body === 'string' ? init.body : null,
      });
      return fetch(input, init);
    };

    const rest = newRest(spyFetch);
    const tokenCountBefore = emulator.store.tokenIssuanceCount;
    const page = await rest.listCourses({ limit: 2 });
    expect(page.results.length).toBe(2);

    const tokenRequest = requests[0]!;
    const tokenUrl = new URL(tokenRequest.url);
    expect(tokenRequest.method).toBe('POST');
    expect(tokenUrl.pathname).toBe('/learn/api/public/v1/oauth2/token');
    expect(tokenUrl.searchParams.get('grant_type')).toBe('client_credentials');
    expect(tokenRequest.authorization).toBe('Basic ' + btoa(apiKey + ':' + apiSecret));
    expect(tokenRequest.contentType).toContain('application/x-www-form-urlencoded');
    expect(tokenRequest.body ?? '').not.toContain('grant_type');

    const apiRequest = requests[1]!;
    const apiUrl = new URL(apiRequest.url);
    expect(apiRequest.method).toBe('GET');
    expect(apiUrl.pathname).toBe('/learn/api/public/v1/courses');
    expect(apiUrl.searchParams.get('limit')).toBe('2');
    expect(apiRequest.authorization).toMatch(/^Bearer bb-demo-/);
    expect(emulator.store.tokenIssuanceCount - tokenCountBefore).toBe(1);

    // Second call reuses the cached token.
    await rest.listCourses({ limit: 1 });
    const tokenRequests = requests.filter(
      (request) => new URL(request.url).pathname === '/learn/api/public/v1/oauth2/token',
    );
    expect(tokenRequests.length).toBe(1);
    expect(emulator.store.tokenIssuanceCount - tokenCountBefore).toBe(1);
  });

  test('refreshes the cached token once on 401 and retries the request', async () => {
    const rest = newRest();
    const first = await rest.listCourses({ limit: 1 });
    expect(first.results.length).toBe(1);

    const tokenCountBefore = emulator.store.tokenIssuanceCount;
    emulator.store.revokeAllAccessTokens();

    const second = await rest.listCourses({ limit: 1 });
    expect(second.results.length).toBe(1);
    expect(emulator.store.tokenIssuanceCount).toBe(tokenCountBefore + 1);
  });

  test('expires a cached token after expires_in minus skew using the injected clock', async () => {
    let now = 1_000_000;
    let tokenSequence = 0;
    const requestedPaths: string[] = [];

    const stubFetch: FetchLike = async (input) => {
      const path = new URL(inputUrl(input)).pathname;
      requestedPaths.push(path);
      if (path === '/learn/api/public/v1/oauth2/token') {
        tokenSequence += 1;
        return new Response(
          JSON.stringify({
            access_token: 'stub-token-' + String(tokenSequence),
            token_type: 'Bearer',
            expires_in: 120,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ results: [], paging: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const rest = new BlackboardRestClient({ allowWrites: true,
      baseUrl: 'http://emulator.invalid',
      key: 'demo-key',
      secret: 'demo-secret',
      fetch: stubFetch,
      now: () => now,
      tokenSkewSeconds: 60,
    });

    await rest.listCourses();
    expect(tokenSequence).toBe(1);

    // expires_in (120) - skew (60) = 60 seconds of usable lifetime.
    now = 1_059_999;
    await rest.listCourses();
    expect(tokenSequence).toBe(1);

    now = 1_060_000;
    await rest.listCourses();
    expect(tokenSequence).toBe(2);
    expect(requestedPaths.filter((path) => path === '/learn/api/public/v1/oauth2/token').length).toBe(2);
  });

  test('retries at most once when the refreshed token still receives 401', async () => {
    let tokenCalls = 0;
    let apiCalls = 0;

    const stubFetch: FetchLike = async (input) => {
      const path = new URL(inputUrl(input)).pathname;
      if (path === '/learn/api/public/v1/oauth2/token') {
        tokenCalls += 1;
        return new Response(
          JSON.stringify({
            access_token: 'stub-' + String(tokenCalls),
            token_type: 'Bearer',
            expires_in: 3600,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      apiCalls += 1;
      return new Response(JSON.stringify({ status: 401, message: 'API request is not authenticated.' }), {
        status: 401,
        headers: { 'content-type': 'application/json;charset=UTF-8' },
      });
    };

    const rest = new BlackboardRestClient({ allowWrites: true,
      baseUrl: 'http://emulator.invalid',
      key: 'demo-key',
      secret: 'demo-secret',
      fetch: stubFetch,
    });

    let caught: unknown;
    try {
      await rest.getUser('user-1001');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BlackboardApiError);
    const apiError = caught as BlackboardApiError;
    expect(apiError.status).toBe(401);
    expect(apiError.message).toBe('API request is not authenticated.');
    expect(apiError.body).toEqual({ status: 401, message: 'API request is not authenticated.' });
    expect(apiError.rest?.message).toBe('API request is not authenticated.');
    expect(tokenCalls).toBe(2);
    expect(apiCalls).toBe(2);
  });

  test('invalid client credentials throw BlackboardApiError from the token endpoint', async () => {
    const rest = newRest(undefined, { secret: 'wrong-secret' });
    let caught: unknown;
    try {
      await rest.listCourses();
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(BlackboardApiError);
    const apiError = caught as BlackboardApiError;
    expect(apiError.status).toBe(401);
    expect(apiError.message).toBe('Invalid client credentials.');
  });
});

describe('BlackboardRestClient error handling', () => {
  test('token endpoint reproduces observed missing-Authorization 400 body', async () => {
    const response = await fetch(baseUrl + '/learn/api/public/v1/oauth2/token?grant_type=client_credentials', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toBe('application/json;charset=UTF-8');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toEqual({
      status: oauthMissingFixture.status,
      message: oauthMissingFixture.message,
      extraInfo: oauthMissingFixture.extraInfo,
    });
    expect(body.message).toBe("Missing request header 'Authorization' for method parameter of type String");
    expect(typeof body.extraInfo).toBe('string');
  });

  test('REST endpoints return observed 401 body without a bearer token', async () => {
    for (const path of ['/learn/api/public/v1/courses', '/learn/api/public/v3/courses', '/learn/api/public/v1/users']) {
      const response = await fetch(baseUrl + path);
      expect(response.status).toBe(401);
      expect(response.headers.get('content-type')).toBe('application/json;charset=UTF-8');
      const body = await response.json();
      expect(body).toEqual(apiUnauthorizedFixture);
      expect((body as { status: number }).status).toBe(401);
      expect((body as { message: string }).message).toBe('API request is not authenticated.');
    }
  });

  test('parses RestException responses into BlackboardApiError with status and body', async () => {
    const rest = newRest();
    let caught: unknown;
    try {
      await rest.getCourse('MISSING101');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BlackboardApiError);
    const apiError = caught as BlackboardApiError;
    expect(apiError.status).toBe(404);
    expect(apiError.method).toBe('GET');
    expect(apiError.url).toContain('/learn/api/public/v1/courses/MISSING101');
    expect(apiError.message).toBe('Course not found: MISSING101');
    expect(apiError.apiMessage).toBe('Course not found: MISSING101');
    expect(apiError.body).toEqual({ status: 404, message: 'Course not found: MISSING101' });
    expect(apiError.rest?.message).toBe('Course not found: MISSING101');
    expect(apiError.rest?.status).toBe(404);
    expect(apiError.code).toBeUndefined();
    expect(apiError.bodySnippet).toContain('Course not found: MISSING101');
  });

  test('handles non-JSON error bodies with a fallback HttpError message', async () => {
    const stubFetch: FetchLike = async (input) => {
      const path = new URL(inputUrl(input)).pathname;
      if (path === '/learn/api/public/v1/oauth2/token') {
        return new Response(JSON.stringify(tokenSuccessFixture), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('upstream exploded', {
        status: 500,
        headers: { 'content-type': 'text/plain' },
      });
    };

    const rest = new BlackboardRestClient({ allowWrites: true,
      baseUrl: 'http://emulator.invalid',
      key: 'demo-key',
      secret: 'demo-secret',
      fetch: stubFetch,
    });

    let caught: unknown;
    try {
      await rest.listCourses();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BlackboardApiError);
    const apiError = caught as BlackboardApiError;
    expect(apiError.status).toBe(500);
    expect(apiError.body).toBe('upstream exploded');
    expect(apiError.bodySnippet).toBe('upstream exploded');
    expect(apiError.message).toContain('Blackboard API HTTP 500');
    expect(apiError.rest).toBeUndefined();
  });

  test('parseRestException accepts numeric and string status variants and rejects non-matching values', () => {
    expect(parseRestException({ status: 400, message: 'bad request' })).toEqual({
      message: 'bad request',
      status: 400,
    });
    expect(
      parseRestException({
        status: '400',
        message: 'bad request',
        code: 'bad',
        developerMessage: 'dev detail',
        extraInfo: 'more info',
      }),
    ).toEqual({
      message: 'bad request',
      status: '400',
      code: 'bad',
      developerMessage: 'dev detail',
      extraInfo: 'more info',
    });
    expect(parseRestException({ status: 400 })).toBeNull();
    expect(parseRestException('nope')).toBeNull();
    expect(parseRestException(null)).toBeNull();
  });

  test('invalid paging parameters produce typed BlackboardApiError 400', async () => {
    const rest = newRest();
    let caught: unknown;
    try {
      await rest.listCourses({ limit: 0 });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(BlackboardApiError);
    const apiError = caught as BlackboardApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.body).toEqual({ status: 400, message: "Invalid 'limit' parameter." });
  });
});

describe('BlackboardRestClient paging and typed wrappers', () => {
  test('paginates with offset/limit and listAll follows paging.nextPage', async () => {
    const rest = newRest();

    const page1 = await rest.listCourses({ limit: 2 });
    expect(page1.results.map((course) => course.courseId)).toEqual(['DEMO101', 'DEMO102']);
    expect(page1.paging?.nextPage).toBeDefined();
    expect(page1.paging?.nextPage).toContain('offset=2');
    expect(page1.paging?.nextPage).toContain('limit=2');

    const page2 = await rest.request<PagedResults<{ courseId: string }>>('GET', page1.paging!.nextPage!);
    expect(page2.results.map((course) => course.courseId)).toEqual(['DEMO201', 'DEMO202']);
    expect(page2.paging?.nextPage).toContain('offset=4');

    const all = await rest.listAllCourses({ limit: 2 });
    expect(all.map((course) => course.courseId)).toEqual(emulator.store.courses.map((course) => course.courseId));
    expect(new Set(all.map((course) => course.id)).size).toBe(all.length);

    const filtered = await rest.listAllCourses({ limit: 1, termId: 'demo-2026-fall' });
    expect(filtered.map((course) => course.courseId)).toEqual(['DEMO101', 'DEMO102', 'ORG-DEMO']);
    expect(filtered.every((course) => course.termId === 'term-demo-2026-fall')).toBe(true);
  });

  test('collectPagedResults follows nextPage values and stops on repeated links', async () => {
    const pages: Record<string, PagedResults<{ id: string }>> = {
      '/first': {
        results: [{ id: 'a' }],
        paging: { nextPage: 'http://example.invalid/second' },
      },
      'http://example.invalid/second': {
        results: [{ id: 'b' }],
        paging: { nextPage: 'http://example.invalid/second' },
      },
    };
    const seen: string[] = [];
    const items = await collectPagedResults(pages['/first']!, async (nextPage) => {
      seen.push(nextPage);
      const page = pages[nextPage];
      if (!page) throw new Error('Unexpected nextPage: ' + nextPage);
      return page;
    });
    expect(items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(seen).toEqual(['http://example.invalid/second']);
  });

  test('course and v3 wrappers return synthetic course data', async () => {
    const rest = newRest();

    const course = await rest.getCourse('DEMO101');
    expect(course.courseId).toBe('DEMO101');
    expect(course.name).toContain('Foundations of Testing');
    expect((await rest.getCourse('course-demo-001')).courseId).toBe('DEMO101');
    expect((await rest.getCourse('externalId:DEMO102')).courseId).toBe('DEMO102');

    const v3Page = await rest.listCoursesV3({ limit: 2 });
    expect(v3Page.results.length).toBe(2);
    expect(v3Page.results[0]?.closedComplete).toBe(false);
    const v3 = await rest.getCourseV3('DEMO101');
    expect(v3.closedComplete).toBe(false);
    expect((await rest.listAllCoursesV3({ limit: 2 })).length).toBe(emulator.store.courses.length);
  });

  test('user and term wrappers support filters, lookups and listAll', async () => {
    const rest = newRest();

    const user = await rest.getUser('user-1001');
    expect(user.userName).toBe('student.demo');
    expect(user.name?.given).toBe('Demo');
    expect(user.contact?.email).toBe('student.demo@example.invalid');
    expect((await rest.getUser('userName:student.demo')).id).toBe('user-1001');

    const users = await rest.listUsers({ userName: 'demo', limit: 2 });
    expect(users.results.length).toBe(2);
    expect(users.paging?.nextPage).toBeDefined();
    expect((await rest.listAllUsers({ limit: 2 })).length).toBe(emulator.store.users.length);
    const emailFiltered = await rest.listUsers({ 'contact.email': 'instructor.demo@example.invalid' });
    expect(emailFiltered.results.map((item) => item.id)).toEqual(['user-1002']);

    const term = await rest.getTerm('term-demo-2026-fall');
    expect(term.name).toContain('Demo Term');
    expect((await rest.getTerm('externalId:demo-2027-spring')).id).toBe('term-demo-2027-spring');
    expect((await rest.listAllTerms({ limit: 1 })).length).toBe(emulator.store.terms.length);
  });

  test('membership wrappers support expand=user, role filters and getCourseUser', async () => {
    const rest = newRest();

    const memberships = await rest.listCourseUsers('DEMO101', { limit: 2, expand: 'user' });
    expect(memberships.results.length).toBe(2);
    expect(memberships.results[0]?.user?.userName).toBe('student.demo');
    expect(memberships.results[1]?.user?.userName).toBe('instructor.demo');
    expect(memberships.paging?.nextPage).toBeDefined();

    const allMemberships = await rest.listAllCourseUsers('DEMO101');
    expect(allMemberships.length).toBe(4);

    const instructors = await rest.listCourseUsers('DEMO101', { role: 'Instructor' });
    expect(instructors.results.map((membership) => membership.userId)).toEqual(['user-1002']);

    const membership = await rest.getCourseUser('DEMO101', 'user-1001', { expand: 'user' });
    expect(membership.courseId).toBe('course-demo-001');
    expect(membership.courseRoleId).toBe('Student');
    expect(membership.user?.userName).toBe('student.demo');
  });

  test('gradebook column, attempt, column grade and user grade wrappers work end-to-end', async () => {
    const rest = newRest();

    const columns = await rest.listGradebookColumns('DEMO101');
    expect(columns.results.map((column) => column.id)).toEqual([
      'column-demo-001',
      'column-demo-002',
      'column-demo-003',
    ]);
    const column = await rest.getGradebookColumn('DEMO101', 'column-demo-001');
    expect(column.name).toContain('Demo Quiz 1');
    expect(column.score?.possible).toBe(10);

    const attemptsPage = await rest.listAttempts('DEMO101', 'column-demo-001', { limit: 1 });
    expect(attemptsPage.results.length).toBe(1);
    expect(attemptsPage.paging?.nextPage).toBeDefined();
    const allAttempts = await rest.listAllAttempts('DEMO101', 'column-demo-001', { limit: 1 });
    expect(allAttempts.map((attempt) => attempt.id)).toEqual([
      'attempt-demo-001',
      'attempt-demo-002',
      'attempt-demo-003',
    ]);
    const completed = await rest.listAttempts('DEMO101', 'column-demo-001', { attemptStatuses: 'Completed' });
    expect(completed.results.map((attempt) => attempt.id)).toEqual(['attempt-demo-001', 'attempt-demo-002']);
    const byUser = await rest.listAttempts('DEMO101', 'column-demo-001', { userId: 'alex.demo' });
    expect(byUser.results.map((attempt) => attempt.id)).toEqual(['attempt-demo-002']);
    const attempt = await rest.getAttempt('DEMO101', 'column-demo-001', 'attempt-demo-001');
    expect(attempt.score).toBe(8.5);
    expect(attempt.feedback).toContain('Synthetic feedback');

    const grades = await rest.listColumnGrades('DEMO101', 'column-demo-001', { limit: 2 });
    expect(grades.results.length).toBe(2);
    expect(grades.paging?.nextPage).toBeDefined();
    expect((await rest.listAllColumnGrades('DEMO101', 'column-demo-001', { limit: 1 })).length).toBe(3);
    const grade = await rest.getColumnGrade('DEMO101', 'column-demo-001', 'user-1001');
    expect(grade.score).toBe(8.5);
    expect(grade.status).toBe('Graded');

    const userGrades = await rest.listGradebookUserGrades('DEMO101', 'user-1001', { limit: 1 });
    expect(userGrades.results.length).toBe(1);
    expect(userGrades.paging?.nextPage).toBeDefined();
    const allUserGrades = await rest.listAllGradebookUserGrades('DEMO101', 'user-1001', { limit: 1 });
    expect(allUserGrades.map((item) => item.columnId)).toEqual([
      'column-demo-001',
      'column-demo-002',
      'column-demo-003',
    ]);
    const alias = await rest.getGradebookUser('DEMO101', 'user-1001');
    expect(alias.results.length).toBe(3);
  });

  test('404s for missing resources carry RestException messages', async () => {
    const rest = newRest();

    for (const [action, expectedStatus, expectedMessage] of [
      [() => rest.getCourse('NOPE'), 404, 'Course not found: NOPE'],
      [() => rest.getUser('nobody'), 404, 'User not found: nobody'],
      [() => rest.getTerm('no-term'), 404, 'Term not found: no-term'],
      [() => rest.getGradebookColumn('DEMO101', 'no-column'), 404, 'Grade column not found: no-column'],
      [
        () => rest.getAttempt('DEMO101', 'column-demo-001', 'no-attempt'),
        404,
        'Attempt not found: no-attempt',
      ],
      [
        () => rest.getColumnGrade('DEMO101', 'column-demo-001', 'nobody'),
        404,
        'Grade not found for user: nobody',
      ],
    ] as const) {
      let caught: unknown;
      try {
        await action();
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(BlackboardApiError);
      const apiError = caught as BlackboardApiError;
      expect(apiError.status).toBe(expectedStatus);
      expect(apiError.message).toBe(expectedMessage);
    }
  });
});
