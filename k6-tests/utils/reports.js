/**
 * Report generation utilities for k6 tests
 */

import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';

/* global __ENV */

/**
 * Generate reports using handleSummary pattern
 * @param {object} data - k6 summary data
 * @param {string} reportName - Name of the report file (without extension)
 * @returns {object} - Object with file paths and content
 */
export function generateReports(data, reportName) {
    // Check if reports are disabled
    const disableReports = __ENV.DISABLE_REPORTS === 'true' || __ENV.DISABLE_REPORTS === '1';

    if (disableReports) {
        // Only return stdout summary if reports are disabled
        return {
            stdout: textSummary(data, { indent: ' ', enableColors: true }),
        };
    }

    // Generate reports: JSON (aggregated) and HTML in separate directories
    return {
        [`reports/json/${reportName}.json`]: JSON.stringify(data),
        [`reports/html/${reportName}.html`]: htmlReport(data),
        stdout: textSummary(data, { indent: ' ', enableColors: true }),
    };
}

export default {
    generateReports,
};
