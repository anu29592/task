import { Job } from './Job';
import { Task } from '../models/Task';
import area from '@turf/area';

export class PolygonAreaJob implements Job {
    async run(task: Task): Promise<object> {
        console.log(`Calculating polygon area for task ${task.taskId}...`);

        let geoJson: any;
        try {
            geoJson = JSON.parse(task.geoJson);
        } catch {
            throw new Error('Invalid GeoJSON: failed to parse input');
        }

        if (!geoJson || !geoJson.type) {
            throw new Error('Invalid GeoJSON: missing type field');
        }

        const calculatedArea = area(geoJson);
        console.log(`Polygon area: ${calculatedArea} m²`);
        return { areaInSquareMeters: calculatedArea };
    }
}
