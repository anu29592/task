import { Job } from './Job';
import { Task } from '../models/Task';
import { EntityManager } from 'typeorm';
import { Result } from '../models/Result';
import { TaskStatus } from '../workers/taskRunner';

export class ReportGenerationJob implements Job {
    constructor(private manager: EntityManager) {}

    async run(task: Task): Promise<object> {
        console.log(`Generating report for task ${task.taskId}...`);

        const taskRepository = this.manager.getRepository(Task);
        const resultRepository = this.manager.getRepository(Result);

        const workflowTasks = await taskRepository.find({
            where: { workflow: { workflowId: task.workflow.workflowId } },
            relations: ['workflow'],
        });

        const precedingTasks = workflowTasks.filter(t => t.taskId !== task.taskId);

        const taskReports = await Promise.all(
            precedingTasks.map(async (t) => {
                const result = t.resultId
                    ? await resultRepository.findOne({ where: { taskId: t.taskId } })
                    : null;
                const entry: any = {
                    taskId: t.taskId,
                    type: t.taskType,
                    output: result ? result.data : null,
                };
                if (t.status === TaskStatus.Failed) {
                    entry.error = 'Task failed';
                }
                return entry;
            })
        );

        return {
            workflowId: task.workflow.workflowId,
            tasks: taskReports,
            finalReport: 'Aggregated data and results',
        };
    }
}
