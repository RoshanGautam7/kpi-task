import { createDashboardService } from './dashboard.service.js';
import { createProjectService } from './project.service.js';
import { createTaskService } from './task.service.js';

export function createWorkServices({ db, clock }) {
  return {
    projects: createProjectService({ db, clock }),
    tasks: createTaskService({ db, clock }),
    dashboard: createDashboardService({ db, clock }),
  };
}
