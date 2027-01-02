import { Router } from 'express';
import { requireJwt } from '../../../middleware/authMiddleware.js';
import { reimbursementAuth } from '../../../middleware/reimbursementAuth.js';
import { marketingWriteRole } from '../../../middleware/marketingWriteRole.js';
import campaignsRouter from '../../../routes/marketing/campaigns.js';
import contentRouter from '../../../routes/marketing/content.js';
import lucyStudioRouter from '../../../routes/marketing/lucyStudio.js';
import leadsRouter from '../../../routes/marketing/leads.js';
import emailsRouter from '../../../routes/marketing/emails.js';
import dashboardRouter from '../../../routes/marketing/dashboard.js';
import approvalsRouter from '../../../routes/marketing/approvals.js';
import calendarRouter from '../../../routes/marketing/calendar.js';
import automationsRouter from '../../../routes/marketing/automations.js';
import pagesRouter from '../../../routes/marketing/pages.js';
import popupsRouter from '../../../routes/marketing/popups.js';
import documentsRouter from '../../../routes/marketing/documents.js';
import brandProfileRouter from '../../../routes/marketing/brandProfile.js';
import templatesRouter from '../../../routes/marketing/templates.js';
import overlayAssetsRouter from '../../../routes/marketing/overlayAssets.js';
import batchRouter from '../../../routes/marketing/batch.js';
import performanceRouter from '../../../routes/marketing/performanceRoutes.js';
import brandProfilesRouter from '../../../routes/marketing/brandProfileRoutes.js';
import instagramRouter from '../../../routes/marketing/instagram.js';
import complianceRouter from '../../../routes/marketing/complianceRoutes.js';
import competitorRouter from '../../../routes/marketing/competitorRoutes.js';
import executiveDashboardRouter from '../../../routes/marketing/dashboardRoutes.js';

const router = Router();

/** After global optionalJwt, require a valid Bearer so req.userId is set (optionalJwt skips invalid/fingerprint-mismatch tokens silently). */
router.use(requireJwt);
router.use(reimbursementAuth);
/** Reading is open to the organization; changing anything takes a manager or admin. Keep this ahead of every router. */
router.use(marketingWriteRole);
router.use('/campaigns', campaignsRouter);
router.use('/content', contentRouter);
router.use('/lucy-studio', lucyStudioRouter);
router.use('/leads', leadsRouter);
router.use('/emails', emailsRouter);
router.use('/pages', pagesRouter);
router.use('/popups', popupsRouter);
router.use('/documents', documentsRouter);
router.use('/brand-profile', brandProfileRouter);
router.use('/dashboard', dashboardRouter);
router.use('/dashboard', executiveDashboardRouter);
router.use('/approvals', approvalsRouter);
router.use('/calendar', calendarRouter);
router.use('/templates', templatesRouter);
router.use('/overlay-assets', overlayAssetsRouter);
router.use('/batch', batchRouter);
router.use('/performance', performanceRouter);
router.use('/brand-profiles', brandProfilesRouter);
router.use('/automations', automationsRouter);
router.use('/instagram', instagramRouter);
router.use('/compliance', complianceRouter);
router.use('/competitors', competitorRouter);

export default router;
