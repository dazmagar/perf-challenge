const { expect } = require('chai');
const request = require('supertest');

const URL = process.env.TEST_SERVER_URL || 'http://localhost:3000';

describe('Count Server - Prod Mode', () => {
    it('POST /reset/ should return 403 in prod mode', async () => {
        const response = await request(URL).post('/reset/').send({});

        expect(response.status).to.equal(403);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('Dev Mode');
    });

    it('POST /reset/ should return 403 with endpoint in prod mode', async () => {
        const response = await request(URL).post('/reset/').send({ endpoint: 'GET /user/:id' });

        expect(response.status).to.equal(403);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('Dev Mode');
    });

    it('POST /take/ should work normally in prod mode', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: 'GET /user/:id' });

        expect(response.status).to.equal(200);
        expect(response.body).to.have.property('accepted');
        expect(response.body).to.have.property('remaining');
        expect(response.body).to.have.property('endpoint', 'GET /user/:id');
    });

    it('POST /take/ should consume tokens correctly in prod mode', async () => {
        const endpoint = 'GET /user/:id';
        const firstResponse = await request(URL).post('/take/').send({ endpoint });

        expect(firstResponse.status).to.equal(200);
        expect(firstResponse.body.accepted).to.equal(true);
        const firstRemaining = firstResponse.body.remaining;

        const secondResponse = await request(URL).post('/take/').send({ endpoint });

        expect(secondResponse.status).to.equal(200);
        expect(secondResponse.body.accepted).to.equal(true);
        expect(secondResponse.body.remaining).to.equal(firstRemaining - 1);
    });

    it('POST /take/ should reject requests when tokens exhausted in prod mode', async () => {
        const endpoint = 'PATCH /user/:id';
        const burst = 10;

        for (let i = 0; i < burst; i++) {
            const response = await request(URL).post('/take/').send({ endpoint });
            expect(response.status).to.equal(200);
            expect(response.body.accepted).to.equal(true);
        }

        const exhaustedResponse = await request(URL).post('/take/').send({ endpoint });

        expect(exhaustedResponse.status).to.equal(200);
        expect(exhaustedResponse.body.accepted).to.equal(false);
        expect(exhaustedResponse.body.remaining).to.equal(0);
    });

    it('GET / should work normally in prod mode', async () => {
        const response = await request(URL).get('/');

        expect(response.status).to.equal(200);
        expect(response.text).to.contain('hello world');
    });
});
