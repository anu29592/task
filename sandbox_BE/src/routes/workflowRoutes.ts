import { Router, Request, Response } from 'express';
import { AppDataSource } from '../data-source';
import { Workflow } from '../models/Workflow';
import { Task } from '../models/Task';
import { TaskStatus } from '../workers/taskRunner';

const router = Router();

router.get('/:id/status', async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const workflowRepository = AppDataSource.getRepository(Workflow);

    const workflow = await workflowRepository.findOne({
        where: { workflowId: id },
        relations: ['tasks'],
    });

    if (!workflow) {
        res.status(404).json({ message: `Workflow ${id} not found` });
        return;
    }

    const completedTasks = workflow.tasks.filter((t: Task) => t.status === TaskStatus.Completed).length;
    const totalTasks = workflow.tasks.length;

    res.status(200).json({
        workflowId: workflow.workflowId,
        status: workflow.status,
        completedTasks,
        totalTasks,
    });
});

router.get('/:id/results', async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const workflowRepository = AppDataSource.getRepository(Workflow);

    const workflow = await workflowRepository.findOne({
        where: { workflowId: id },
    });

    if (!workflow) {
        res.status(404).json({ message: `Workflow ${id} not found` });
        return;
    }

    if (workflow.status !== 'completed') {
        res.status(400).json({
            message: `Workflow ${id} is not yet completed`,
            status: workflow.status,
        });
        return;
    }

    res.status(200).json({
        workflowId: workflow.workflowId,
        status: workflow.status,
        finalResult: workflow.finalResult ? JSON.parse(workflow.finalResult) : null,
    });
});

export default router;
