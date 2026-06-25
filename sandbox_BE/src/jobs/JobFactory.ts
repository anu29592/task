import { EntityManager } from 'typeorm';
import { Job } from './Job';
import { DataAnalysisJob } from './DataAnalysisJob';
import { EmailNotificationJob } from './EmailNotificationJob';
import { PolygonAreaJob } from './PolygonAreaJob';
import { ReportGenerationJob } from './ReportGenerationJob';

const jobMap: Record<string, (manager?: EntityManager) => Job> = {
    analysis: () => new DataAnalysisJob(),
    notification: () => new EmailNotificationJob(),
    polygonArea: () => new PolygonAreaJob(),
    reportGeneration: (manager) => {
        if (!manager) throw new Error('EntityManager is required for ReportGenerationJob');
        return new ReportGenerationJob(manager);
    },
};

export function getJobForTaskType(taskType: string, manager?: EntityManager): Job {
    const jobFactory = jobMap[taskType];
    if (!jobFactory) {
        throw new Error(`No job found for task type: ${taskType}`);
    }
    return jobFactory(manager);
}
