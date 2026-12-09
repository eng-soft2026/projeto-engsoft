import { getPrisma } from "../src/lib/prisma.js";
import {
    formatJobReport,
    jobReportService,
} from "../src/services/job-report-service.js";

try {
    const report = await jobReportService.buildReport();
    process.stdout.write(formatJobReport(report));
} catch (error) {
    process.stderr.write(`Job report failed: ${error.message}\n`);
    process.exitCode = 1;
} finally {
    await getPrisma().$disconnect();
}
