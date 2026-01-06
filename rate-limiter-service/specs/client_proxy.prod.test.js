const { expect } = require('chai');
const request = require('supertest');

const PROXY_URL = process.env.TEST_PROXY_URL || 'http://localhost:4000';

describe('Client Proxy - Prod Mode', () => {
    it('POST /take/ should return 503 when count server is unavailable', async () => {
        const response = await request(PROXY_URL).post('/take/').send({ endpoint: 'GET /user/:id' });

        expect(response.status).to.equal(503);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('Count server unavailable');
    });

    it('POST /take/ should return 400 for missing endpoint field even when count server unavailable', async () => {
        const response = await request(PROXY_URL).post('/take/').send({});

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ should return 400 for invalid endpoint type even when count server unavailable', async () => {
        const response = await request(PROXY_URL).post('/take/').send({ endpoint: 123 });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ should return 400 for empty string endpoint even when count server unavailable', async () => {
        const response = await request(PROXY_URL).post('/take/').send({ endpoint: '' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ should return 400 for whitespace-only endpoint even when count server unavailable', async () => {
        const response = await request(PROXY_URL).post('/take/').send({ endpoint: '   ' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('GET / should work normally in prod mode', async () => {
        const response = await request(PROXY_URL).get('/');

        expect(response.status).to.equal(200);
        expect(response.text).to.contain('hello world');
    });
});
