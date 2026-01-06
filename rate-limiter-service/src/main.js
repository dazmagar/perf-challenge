const clientProxyApp = require('./client_proxy');
const countApp = require('./count_server');
const loadBalancerApp = require('./load_balancer');

const COUNT_APP_PORT = process.env.COUNT_NODE_PORT || 3000;
const CLIENT_PROXY_PORT = process.env.PROXY_PORT || 4000;
const LB_PORT = process.env.LB_PORT || 5000;
const RUN_MODE = process.env.RUN_MODE || 'development';

switch (RUN_MODE) {
    case 'development':
        countApp.listen(COUNT_APP_PORT, () => {
            console.log(`count_server api listening on port ${COUNT_APP_PORT}...`);
            clientProxyApp.listen(CLIENT_PROXY_PORT, () => {
                console.log(`Client Proxy Service API listening on port ${CLIENT_PROXY_PORT}`);
            });
        });
        break;
    case 'client_proxy':
        clientProxyApp.listen(CLIENT_PROXY_PORT, () => {
            console.log(`Client Proxy Service API listening on port ${CLIENT_PROXY_PORT}`);
        });
        break;
    case 'count_server':
        countApp.listen(COUNT_APP_PORT, () => {
            console.log(`count_server api listening on port ${COUNT_APP_PORT}...`);
        });
        break;
    case 'load_balancer':
        loadBalancerApp.listen(LB_PORT, () => {
            console.log(`Load Balancer listening on port ${LB_PORT}`);
        });
        break;
    default:
        console.log('Missing RUN_MODE environment variable.');
}
