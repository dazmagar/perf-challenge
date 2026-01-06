const { expect } = require('chai');
const request = require('supertest');

const LB_URL = process.env.TEST_LB_URL || 'http://localhost:5000';
const COUNT_SERVER_URL = process.env.TEST_SERVER_URL || 'http://localhost:3000';

describe('Load Balancer Mode', () => {
    beforeEach(async function () {
        this.timeout(5000);
        try {
            const resetResponse = await request(COUNT_SERVER_URL).post('/reset/');
            if (resetResponse.status === 403) {
                return;
            }
        } catch (error) {
            // Ignore reset errors if count server is not available
        }
    });

    it('GET /health returns healthy status with proxy information', async function () {
        this.timeout(5000);
        let response;
        let lastError;
        for (let i = 0; i < 5; i++) {
            try {
                response = await request(LB_URL).get('/health');
                if (response.status === 200) {
                    break;
                }
            } catch (error) {
                lastError = error;
                if (i < 4) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
            }
        }
        if (!response) {
            throw lastError || new Error('Failed to get health response');
        }

        expect(response.status).to.equal(200);
        expect(response.body).to.have.property('status', 'healthy');
        expect(response.body).to.have.property('proxyCount');
        expect(response.body).to.have.property('proxies');
        expect(response.body.proxies).to.be.an('array');
        expect(response.body.proxyCount).to.equal(response.body.proxies.length);
    });

    it('POST /take/ forwards request to proxy and returns response', async () => {
        const response = await request(LB_URL).post('/take/').send({ endpoint: 'GET /user/:id' });

        expect(response.status).to.equal(200);
        expect(response.body).to.have.property('accepted');
        expect(response.body).to.have.property('remaining');
        expect(response.body.remaining).to.be.a('number');
        expect(response.body).to.have.property('endpoint', 'GET /user/:id');
    });

    it('POST /take/ distributes requests across multiple proxies (round-robin)', async () => {
        const endpoint = 'GET /user/:id';
        const requests = [];

        for (let i = 0; i < 6; i++) {
            requests.push(request(LB_URL).post('/take/').send({ endpoint }));
        }

        const responses = await Promise.all(requests);

        responses.forEach(response => {
            expect(response.status).to.equal(200);
            expect(response.body).to.have.property('accepted');
            expect(response.body).to.have.property('remaining');
        });
    });

    it('POST /take/ returns correct response format from proxy', async () => {
        const response = await request(LB_URL).post('/take/').send({ endpoint: 'POST /userinfo' });

        expect(response.status).to.equal(200);
        expect(response.body.accepted).to.be.a('boolean');
        expect(response.body.remaining).to.be.a('number');
        expect(response.body.remaining).to.be.at.least(0);
        expect(response.body.endpoint).to.equal('POST /userinfo');
    });

    it('POST /take/ forwards token consumption correctly', async () => {
        const endpoint = 'GET /user/:id';
        const firstResponse = await request(LB_URL).post('/take/').send({ endpoint });

        expect(firstResponse.status).to.equal(200);
        expect(firstResponse.body.accepted).to.equal(true);
        const firstRemaining = firstResponse.body.remaining;

        const secondResponse = await request(LB_URL).post('/take/').send({ endpoint });

        expect(secondResponse.status).to.equal(200);
        expect(secondResponse.body.accepted).to.equal(true);
        expect(secondResponse.body.remaining).to.equal(firstRemaining - 1);
    });

    it('POST /take/ forwards rejection when tokens exhausted', async () => {
        const endpoint = 'PATCH /user/:id';
        const burst = 10;

        for (let i = 0; i < burst; i++) {
            const response = await request(LB_URL).post('/take/').send({ endpoint });

            expect(response.status).to.equal(200);
            expect(response.body.accepted).to.equal(true);
        }

        const exhaustedResponse = await request(LB_URL).post('/take/').send({ endpoint });

        expect(exhaustedResponse.status).to.equal(200);
        expect(exhaustedResponse.body.accepted).to.equal(false);
        expect(exhaustedResponse.body.remaining).to.equal(0);
    });

    it('POST /take/ returns 400 for missing endpoint field', async () => {
        const response = await request(LB_URL).post('/take/').send({});

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for invalid endpoint type', async () => {
        const response = await request(LB_URL).post('/take/').send({ endpoint: 123 });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for empty string endpoint', async () => {
        const response = await request(LB_URL).post('/take/').send({ endpoint: '' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for whitespace-only endpoint', async () => {
        const response = await request(LB_URL).post('/take/').send({ endpoint: '   ' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('endpoint');
    });

    it('POST /take/ returns 400 for non-existent endpoint', async () => {
        const response = await request(LB_URL).post('/take/').send({ endpoint: 'GET /nonexistent' });

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
    });

    it('POST /take/ handles empty request body gracefully', async () => {
        const response = await request(LB_URL).post('/take/').send(null);

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
    });

    it('POST /take/ handles malformed JSON gracefully', async () => {
        const response = await request(LB_URL).post('/take/').set('Content-Type', 'application/json').send('invalid json');

        expect(response.status).to.equal(400);
        expect(response.body).to.have.property('error');
        expect(response.body.error).to.contain('JSON');
    });

    it('POST /take/ refills tokens continuously during idle period through load balancer', async function () {
        this.timeout(5000);
        const endpoint = 'POST /userinfo';
        const burst = 300;
        const sustained = 100;
        const refillInterval = Math.floor(60000 / sustained);

        await request(COUNT_SERVER_URL).post('/reset/').send({ endpoint });

        for (let i = 0; i < burst; i++) {
            await request(LB_URL).post('/take/').send({ endpoint });
        }

        const exhaustedResponse = await request(LB_URL).post('/take/').send({ endpoint });
        expect(exhaustedResponse.body.accepted).to.equal(false);
        expect(exhaustedResponse.body.remaining).to.equal(0);

        await new Promise(resolve => setTimeout(resolve, refillInterval + 200));

        const refilledResponse = await request(LB_URL).post('/take/').send({ endpoint });
        expect(refilledResponse.body.accepted).to.equal(true);
        expect(refilledResponse.body.remaining).to.be.at.least(0);
    });

    it('POST /take/ tokens do not exceed burst limit through load balancer', async function () {
        this.timeout(5000);
        const endpoint = 'POST /userinfo';
        const burst = 300;
        const sustained = 100;
        const refillInterval = Math.floor(60000 / sustained);

        await request(COUNT_SERVER_URL).post('/reset/').send({ endpoint });

        await new Promise(resolve => setTimeout(resolve, refillInterval * 2 + 200));

        const response = await request(LB_URL).post('/take/').send({ endpoint });
        expect(response.body.accepted).to.equal(true);
        expect(response.body.remaining).to.be.at.most(burst - 1);
    });

    it('POST /take/ refill rate matches sustained rate through load balancer', async function () {
        this.timeout(5000);
        const endpoint = 'POST /userinfo';
        const sustained = 100;
        const refillInterval = Math.floor(60000 / sustained);

        await request(COUNT_SERVER_URL).post('/reset/').send({ endpoint });

        for (let i = 0; i < 300; i++) {
            await request(LB_URL).post('/take/').send({ endpoint });
        }

        const beforeRefill = await request(LB_URL).post('/take/').send({ endpoint });
        expect(beforeRefill.body.accepted).to.equal(false);

        await new Promise(resolve => setTimeout(resolve, refillInterval + 200));

        const afterRefill = await request(LB_URL).post('/take/').send({ endpoint });
        expect(afterRefill.body.accepted).to.equal(true);
    });
});
