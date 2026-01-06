const { expect } = require('chai');
const request = require('supertest');

const URL = process.env.TEST_SERVER_URL || 'http://localhost:3000';

describe('Count Server - Dev Mode', () => {
    beforeEach(async () => {
        const resetResponse = await request(URL).post('/reset/');
        if (resetResponse.status === 403) {
            return;
        }
    });
    it('GET / responds with hello world', async () => {
        const response = await request(URL).get('/');

        expect(response.status).to.equal(200);
        expect(response.text).to.contain('hello world');
    });

    it('POST /take/ returns 400 for non-existent endpoint', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: 'GET /nonexistent' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
    });

    it('POST /take/ accepts request with valid endpoint and returns accepted=true', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: 'GET /user/:id' });

        expect(response.status).to.equal(200);
        expect(response.body).to.have.property('accepted', true);
        expect(response.body).to.have.property('remaining');
        expect(response.body.remaining).to.be.a('number');
        expect(response.body.remaining).to.be.at.least(0);
        expect(response.body).to.have.property('endpoint', 'GET /user/:id');
    });

    it('POST /take/ returns remaining tokens count', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: 'POST /userinfo' });

        expect(response.status).to.equal(200);
        expect(response.body.accepted).to.equal(true);
        expect(response.body.remaining).to.be.a('number');
        expect(response.body.remaining).to.be.at.least(0);
        expect(response.body.remaining).to.be.at.most(300);
    });

    it('POST /take/ consumes tokens correctly on multiple requests', async () => {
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

    it('POST /take/ rejects request when tokens are exhausted', async () => {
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

    it('POST /take/ returns 400 for missing endpoint field', async () => {
        const response = await request(URL).post('/take/').send({});

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for invalid endpoint type', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: 123 });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for empty string endpoint', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: '' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for whitespace-only endpoint', async () => {
        const response = await request(URL).post('/take/').send({ endpoint: '   ' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /reset/ resets all token buckets', async () => {
        const endpoint = 'GET /user/:id';
        const burst = 10;

        for (let i = 0; i < burst; i++) {
            await request(URL).post('/take/').send({ endpoint });
        }

        const exhaustedResponse = await request(URL).post('/take/').send({ endpoint });
        expect(exhaustedResponse.body.accepted).to.equal(false);
        expect(exhaustedResponse.body.remaining).to.equal(0);

        const resetResponse = await request(URL).post('/reset/').send({});
        expect(resetResponse.status).to.equal(200);
        expect(resetResponse.body).to.have.property('message', 'All token buckets reset');

        const afterResetResponse = await request(URL).post('/take/').send({ endpoint });
        expect(afterResetResponse.body.accepted).to.equal(true);
        expect(afterResetResponse.body.remaining).to.equal(burst - 1);
    });

    it('POST /reset/ resets specific endpoint token bucket', async () => {
        const endpoint1 = 'GET /user/:id';
        const endpoint2 = 'PATCH /user/:id';
        const burst1 = 10;
        const burst2 = 10;

        for (let i = 0; i < burst1; i++) {
            await request(URL).post('/take/').send({ endpoint: endpoint1 });
        }
        for (let i = 0; i < burst2; i++) {
            await request(URL).post('/take/').send({ endpoint: endpoint2 });
        }

        const exhausted1 = await request(URL).post('/take/').send({ endpoint: endpoint1 });
        const exhausted2 = await request(URL).post('/take/').send({ endpoint: endpoint2 });
        expect(exhausted1.body.accepted).to.equal(false);
        expect(exhausted2.body.accepted).to.equal(false);

        const resetResponse = await request(URL).post('/reset/').send({ endpoint: endpoint1 });
        expect(resetResponse.status).to.equal(200);
        expect(resetResponse.body).to.have.property('message');
        expect(resetResponse.body.message).to.contain(endpoint1);

        const afterReset1 = await request(URL).post('/take/').send({ endpoint: endpoint1 });
        const afterReset2 = await request(URL).post('/take/').send({ endpoint: endpoint2 });
        expect(afterReset1.body.accepted).to.equal(true);
        expect(afterReset1.body.remaining).to.equal(burst1 - 1);
        expect(afterReset2.body.accepted).to.equal(false);
    });

    it('POST /reset/ returns 400 for non-existent endpoint', async () => {
        const response = await request(URL).post('/reset/').send({ endpoint: 'GET /nonexistent' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('not found');
    });

    it('POST /reset/ returns 400 for invalid endpoint type', async () => {
        const response = await request(URL).post('/reset/').send({ endpoint: 123 });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /reset/ returns 400 for empty string endpoint', async () => {
        const response = await request(URL).post('/reset/').send({ endpoint: '' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ handles token refill calculation correctly', async function () {
        this.timeout(5000);
        const endpoint = 'POST /userinfo';
        const sustained = 100;
        const refillInterval = Math.floor(60000 / sustained);

        await request(URL).post('/reset/').send({ endpoint });

        const firstResponse = await request(URL).post('/take/').send({ endpoint });
        expect(firstResponse.body.accepted).to.equal(true);
        const initialRemaining = firstResponse.body.remaining;

        await new Promise(resolve => setTimeout(resolve, refillInterval + 200));

        const secondResponse = await request(URL).post('/take/').send({ endpoint });
        expect(secondResponse.body.accepted).to.equal(true);
        expect(secondResponse.body.remaining).to.be.at.least(initialRemaining);
    });

    it('POST /take/ handles malformed JSON gracefully', async () => {
        const response = await request(URL).post('/take/').set('Content-Type', 'application/json').send('invalid json');

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('JSON');
    });
});
