import { Router } from 'express';
import type { AppContext } from '../lib/app-context';
import { countOpenAlerts, listAlerts, parseAlertListQuery } from '../services/alerts/ops-alert-query-service';
import { getDailyReport, parseDailyReportQuery } from '../services/daily/daily-report-query-service';

/** Mounted at /alerts (list, counts); the daily report is a sibling route so it is exported separately. */
export const createAdminAlertsRoutes = ({ env }: AppContext): Router => {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/counts', async (_req, res) => {
    res.json(await countOpenAlerts());
  });

  router.get('/', async (req, res) => {
    res.json(await listAlerts(parseAlertListQuery(req.query), env));
  });

  return router;
};

export const createAdminDailyReportRoutes = ({ env }: AppContext): Router => {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/', async (req, res) => {
    res.json(await getDailyReport(parseDailyReportQuery(req.query), env));
  });
  return router;
};
