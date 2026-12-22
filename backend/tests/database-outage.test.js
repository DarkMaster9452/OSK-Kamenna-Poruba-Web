const request = require('supertest');

jest.mock('dotenv', () => ({ config: jest.fn() }));

const mockOutage = Object.assign(
  new Error('Authentication failed against database server, the provided credentials are not valid.'),
  { name: 'PrismaClientInitializationError' }
);

jest.mock('../src/data/db', () => {
  const fail = jest.fn(() => Promise.reject(mockOutage));
  const model = { findMany: fail, findFirst: fail, findUnique: fail };
  return { user: model, blogPost: model, $queryRaw: fail };
});

const app = require('../src/app');
const env = require('../src/config/env');
const { signAccessToken } = require('../src/services/token.service');

function expectOutage(response) {
  expect(response.status).toBe(503);
  expect(response.body.message).toMatch(/dočasne nedostupná/);
  expect(response.text).not.toMatch(/database|credentials/i);
}

describe('výpadok databázy', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  test('blog vráti 503 bez interných detailov', async () => {
    expectOutage(await request(app).get('/api/blog'));
    expectOutage(await request(app).get('/api/blog/slug/nejaky-clanok'));
  });

  test('prihlásenie vráti 503 bez interných detailov', async () => {
    const response = await request(app)
      .post('/api/login')
      .set('Cookie', '_csrf=abc')
      .set('x-csrf-token', 'abc')
      .send({ username: 'tester', password: 'heslo123' });
    expectOutage(response);
  });

  test('platná relácia sa nevyhodnotí ako odhlásenie (401)', async () => {
    const token = signAccessToken({ sub: 'u1', username: 'tester', role: 'admin' });
    expectOutage(await request(app).get('/api/me').set('Cookie', `${env.cookieName}=${token}`));
  });

  test('neplatná relácia stále vráti 401', async () => {
    const response = await request(app).get('/api/me').set('Cookie', `${env.cookieName}=zly-token`);
    expect(response.status).toBe(401);
  });
});
