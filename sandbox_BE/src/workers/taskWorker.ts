import { AppDataSource } from '../data-source';
import { Task } from '../models/Task';
import { TaskRunner, TaskStatus } from './taskRunner';

export async function taskWorker() {
    const taskRepository = AppDataSource.getRepository(Task);
    const taskRunner = new TaskRunner(taskRepository);

    while (true) {
        const queuedTasks = await taskRepository.find({
            where: { status: TaskStatus.Queued },
            relations: ['workflow'],
            order: { stepNumber: 'ASC' },
        });

        let taskToRun: Task | null = null;
        for (const t of queuedTasks) {
            if (!t.dependencyId) {
                taskToRun = t;
                break;
            }
            const dependency = await taskRepository.findOne({ where: { taskId: t.dependencyId } });
            if (dependency && dependency.status === TaskStatus.Completed) {
                taskToRun = t;
                break;
            }
        }

        if (taskToRun) {
            try {
                await taskRunner.run(taskToRun);
            } catch (error) {
                console.error('Task execution failed. Task status has already been updated by TaskRunner.');
                console.error(error);
            }
        }

        await new Promise(resolve => setTimeout(resolve, 5000));
    }
}
