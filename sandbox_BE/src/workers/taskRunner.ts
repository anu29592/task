import { Repository } from 'typeorm';
import { Task } from '../models/Task';
import { getJobForTaskType } from '../jobs/JobFactory';
import { WorkflowStatus } from '../workflows/WorkflowFactory';
import { Workflow } from '../models/Workflow';
import { Result } from '../models/Result';

export enum TaskStatus {
    Queued = 'queued',
    InProgress = 'in_progress',
    Completed = 'completed',
    Failed = 'failed',
}

export class TaskRunner {
    constructor(private taskRepository: Repository<Task>) {}

    async run(task: Task): Promise<void> {
        task.status = TaskStatus.InProgress;
        task.progress = 'starting job...';
        await this.taskRepository.save(task);

        const manager = this.taskRepository.manager;
        const job = getJobForTaskType(task.taskType, manager);

        try {
            console.log(`Starting job ${task.taskType} for task ${task.taskId}...`);
            const resultRepository = manager.getRepository(Result);
            const taskResult = await job.run(task);
            console.log(`Job ${task.taskType} for task ${task.taskId} completed successfully.`);

            const result = new Result();
            result.taskId = task.taskId!;
            result.data = JSON.stringify(taskResult || {});
            await resultRepository.save(result);

            task.resultId = result.resultId!;
            task.output = result.data;
            task.status = TaskStatus.Completed;
            task.progress = null;
            await this.taskRepository.save(task);
        } catch (error: any) {
            console.error(`Error running job ${task.taskType} for task ${task.taskId}:`, error);
            task.status = TaskStatus.Failed;
            task.progress = null;
            await this.taskRepository.save(task);
            throw error;
        }

        const workflowRepository = manager.getRepository(Workflow);
        const currentWorkflow = await workflowRepository.findOne({
            where: { workflowId: task.workflow.workflowId },
            relations: ['tasks'],
        });

        if (currentWorkflow) {
            const allCompleted = currentWorkflow.tasks.every(t => t.status === TaskStatus.Completed);
            const anyFailed = currentWorkflow.tasks.some(t => t.status === TaskStatus.Failed);

            if (anyFailed) {
                currentWorkflow.status = WorkflowStatus.Failed;
                const failedInfo = currentWorkflow.tasks.map(t => ({
                    taskId: t.taskId,
                    type: t.taskType,
                    status: t.status,
                    output: t.output ?? null,
                }));
                currentWorkflow.finalResult = JSON.stringify(failedInfo);
            } else if (allCompleted) {
                currentWorkflow.status = WorkflowStatus.Completed;
                const resultRepository = manager.getRepository(Result);
                const aggregated = await Promise.all(
                    currentWorkflow.tasks.map(async (t) => {
                        const result = t.resultId
                            ? await resultRepository.findOne({ where: { taskId: t.taskId } })
                            : null;
                        return {
                            taskId: t.taskId,
                            type: t.taskType,
                            output: result ? result.data : null,
                        };
                    })
                );
                currentWorkflow.finalResult = JSON.stringify(aggregated);
            } else {
                currentWorkflow.status = WorkflowStatus.InProgress;
            }

            await workflowRepository.save(currentWorkflow);
        }
    }
}
