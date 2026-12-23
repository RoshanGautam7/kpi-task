import { createCheckinService } from './checkin.service.js';
import { createDashboardService } from './dashboard.service.js';
import { createKpiService } from './kpi.service.js';
import { createProjectService } from './project.service.js';
import { createTaskService } from './task.service.js';

export function createWorkServices({ db, clock }) {
  return {
    projects: createProjectService({ db, clock }),
    tasks: createTaskService({ db, clock }),
    dashboard: createDashboardService({ db, clock }),
    kpi: createKpiService({ db, clock }),
    checkins: createCheckinService({ db, clock }),
  };
}
