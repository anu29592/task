import * as fs from 'fs';
import * as yaml from 'js-yaml';
import { DataSource } from 'typeorm';
import { Workflow } from '../models/Workflow';
import { Task } from '../models/Task';
import { TaskStatus } from '../workers/taskRunner';

export enum WorkflowStatus {
    Initial = 'initial',
    InProgress = 'in_progress',
    Completed = 'completed',
    Failed = 'failed',
}

interface WorkflowStep {
    taskType: string;
    stepNumber: number;
    dependsOn?: number;
}

interface WorkflowDefinition {
    name: string;
    steps: WorkflowStep[];
}

export class WorkflowFactory {
    constructor(private dataSource: DataSource) {}

    async createWorkflowFromYAML(filePath: string, clientId: string, geoJson: string): Promise<Workflow> {
        const fileContent = fs.readFileSync(filePath, 'utf8');
        const workflowDef = yaml.load(fileContent) as WorkflowDefinition;

        const workflowRepository = this.dataSource.getRepository(Workflow);
        const taskRepository = this.dataSource.getRepository(Task);

        const workflow = new Workflow();
        workflow.clientId = clientId;
        workflow.status = WorkflowStatus.Initial;
        const savedWorkflow = await workflowRepository.save(workflow);

        const tasks: Task[] = workflowDef.steps.map(step => {
            const task = new Task();
            task.clientId = clientId;
            task.geoJson = geoJson;
            task.status = TaskStatus.Queued;
            task.taskType = step.taskType;
            task.stepNumber = step.stepNumber;
            task.workflow = savedWorkflow;
            return task;
        });

        const savedTasks = await taskRepository.save(tasks);

        // Build stepNumber → taskId map for dependency resolution
        const stepToTaskId = new Map<number, string>();
        savedTasks.forEach((t, i) => {
            stepToTaskId.set(workflowDef.steps[i].stepNumber, t.taskId);
        });

        // Apply dependencyId where dependsOn is specified
        let needsUpdate = false;
        savedTasks.forEach((t, i) => {
            const step = workflowDef.steps[i];
            if (step.dependsOn !== undefined) {
                const depTaskId = stepToTaskId.get(step.dependsOn);
                if (depTaskId) {
                    t.dependencyId = depTaskId;
                    needsUpdate = true;
                }
            }
        });

        if (needsUpdate) {
            await taskRepository.save(savedTasks);
        }

        return savedWorkflow;
    }
}
