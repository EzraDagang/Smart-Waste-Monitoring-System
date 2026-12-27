# Module file inventory

Updated against branch `ezra-feature`, commit `effc15e` (26 December 2026).

This inventory covers the six requested modules and their active implementation files, database migrations, runtime and CSV template assets, and related tests. Counts refer to whole files. Shared files appear under each relevant module. General infrastructure is listed separately. Documentation, diagrams, development-only report mocks and unused report components are outside the counted inventory.

## Summary

| Module | Implementation and assets | Related tests | Total |
| --- | ---: | ---: | ---: |
| Dashboard | 17 | 5 | 22 |
| AI Assistant | 36 | 14 | 50 |
| Data Submission (Upload CSV) | 23 | 4 | 27 |
| Reports | 39 | 9 | 48 |
| Public Transparency | 15 | 4 | 19 |
| Account Settings (Accounts & Roles) | 17 | 2 | 19 |
| **Distinct across six modules** | **121** | **33** | **154** |

Shared infrastructure contributes 20 files, of which 4 also appear in the six module lists. **170 distinct files overall (137 implementation and asset files, 33 test files).**

## Dashboard (17 implementation and asset files, 5 tests)

Administrative dashboard summaries, waste breakdowns, filters, charts, PTJ counts and caching (`/`).

### Frontend (8)

- ~~[`frontend/src/pages/Dashboard.tsx`](../frontend/src/pages/Dashboard.tsx)~~
- ~~[`frontend/src/styles/App.css`](../frontend/src/styles/App.css) **Shared with Public Transparency**~~
- ~~[`frontend/src/styles/dashboard.css`](../frontend/src/styles/dashboard.css)~~
- ~~[`frontend/src/services/dataManagementService.ts`](../frontend/src/services/dataManagementService.ts) **Shared with AI Assistant, Public Transparency**~~
- ~~[`frontend/src/services/userService.ts`](../frontend/src/services/userService.ts) **Shared with Account Settings (Accounts & Roles)**~~
- ~~[`frontend/src/utils/dashboardCache.ts`](../frontend/src/utils/dashboardCache.ts) **Shared with Data Submission (Upload CSV), Account Settings (Accounts & Roles)**~~
- [`frontend/src/utils/dashboardSummary.ts`](../frontend/src/utils/dashboardSummary.ts) **Shared with Public Transparency**
- [`frontend/src/types/dashboardSummary.ts`](../frontend/src/types/dashboardSummary.ts) **Shared with Public Transparency**

### Backend (9)

- [`backend/src/routes/dataManagementRouter.ts`](../backend/src/routes/dataManagementRouter.ts) **Shared with AI Assistant, Public Transparency**
- [`backend/src/controllers/dataManagementController.ts`](../backend/src/controllers/dataManagementController.ts) **Shared with AI Assistant, Public Transparency**
- [`backend/src/services/dataManagementService.ts`](../backend/src/services/dataManagementService.ts) **Shared with AI Assistant, Public Transparency**
- [`backend/src/types/dashboardSummary.ts`](../backend/src/types/dashboardSummary.ts) **Shared with Public Transparency**
- [`backend/src/utils/wasteWeights.ts`](../backend/src/utils/wasteWeights.ts) **Shared with AI Assistant, Reports, Public Transparency**
- [`backend/src/routes/userRoutes.ts`](../backend/src/routes/userRoutes.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/controllers/userController.ts`](../backend/src/controllers/userController.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/services/userService.ts`](../backend/src/services/userService.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/models/userModel.ts`](../backend/src/models/userModel.ts) **Shared with Account Settings (Accounts & Roles)**

### Tests (5)

- [`frontend/src/test/component/DashboardCache.test.tsx`](../frontend/src/test/component/DashboardCache.test.tsx)
- [`frontend/tests/dashboardSummaryHttp.test.mjs`](../frontend/tests/dashboardSummaryHttp.test.mjs) **Shared with Public Transparency**
- [`backend/src/tests/controllers/dashboardSummary.test.ts`](../backend/src/tests/controllers/dashboardSummary.test.ts) **Shared with Public Transparency**
- [`backend/src/tests/services/dataManagementService.test.ts`](../backend/src/tests/services/dataManagementService.test.ts)
- [`backend/src/tests/utils/wasteWeights.test.ts`](../backend/src/tests/utils/wasteWeights.test.ts) **Shared with AI Assistant, Reports, Public Transparency**

## AI Assistant (36 implementation and asset files, 14 tests)

Conversational waste analytics, Gemini integration, saved conversation history, analytical queries, response generation and visualisations (`/assistant`).

### Frontend (9)

- [`frontend/src/pages/AiAssistant.tsx`](../frontend/src/pages/AiAssistant.tsx)
- [`frontend/src/components/assistant/AssistantReply.tsx`](../frontend/src/components/assistant/AssistantReply.tsx)
- [`frontend/src/components/assistant/AnalysisDetails.tsx`](../frontend/src/components/assistant/AnalysisDetails.tsx)
- [`frontend/src/components/assistant/Visualisation.tsx`](../frontend/src/components/assistant/Visualisation.tsx)
- [`frontend/src/components/assistant/format.ts`](../frontend/src/components/assistant/format.ts)
- [`frontend/src/services/assistantService.ts`](../frontend/src/services/assistantService.ts)
- [`frontend/src/services/dataManagementService.ts`](../frontend/src/services/dataManagementService.ts) **Shared with Dashboard, Public Transparency**
- [`frontend/src/types/assistant.ts`](../frontend/src/types/assistant.ts)
- [`frontend/src/styles/assistant.css`](../frontend/src/styles/assistant.css)

### Backend (26)

- [`backend/src/routes/aiAssistantRouter.ts`](../backend/src/routes/aiAssistantRouter.ts)
- [`backend/src/controllers/aiAssistantController.ts`](../backend/src/controllers/aiAssistantController.ts)
- [`backend/src/services/aiAssistantService.ts`](../backend/src/services/aiAssistantService.ts)
- [`backend/src/services/llmService.ts`](../backend/src/services/llmService.ts)
- [`backend/src/services/conversationService.ts`](../backend/src/services/conversationService.ts)
- [`backend/src/services/conversationStore.ts`](../backend/src/services/conversationStore.ts)
- [`backend/src/services/responseTemplateService.ts`](../backend/src/services/responseTemplateService.ts)
- [`backend/src/services/wasteAnalyticsService.ts`](../backend/src/services/wasteAnalyticsService.ts)
- [`backend/src/services/kpiService.ts`](../backend/src/services/kpiService.ts)
- [`backend/src/middleware/assistantRequestGuard.ts`](../backend/src/middleware/assistantRequestGuard.ts)
- [`backend/src/validators/analyticalQueryValidator.ts`](../backend/src/validators/analyticalQueryValidator.ts)
- [`backend/src/config/analyticalTools.ts`](../backend/src/config/analyticalTools.ts)
- [`backend/src/types/aiAssistant.ts`](../backend/src/types/aiAssistant.ts)
- [`backend/src/utils/analyticalCalculations.ts`](../backend/src/utils/analyticalCalculations.ts)
- [`backend/src/utils/collectionAreaResolver.ts`](../backend/src/utils/collectionAreaResolver.ts)
- [`backend/src/utils/reportingPeriodResolver.ts`](../backend/src/utils/reportingPeriodResolver.ts)
- [`backend/src/utils/unsupportedAnalysis.ts`](../backend/src/utils/unsupportedAnalysis.ts)
- [`backend/src/utils/wasteMetricRegistry.ts`](../backend/src/utils/wasteMetricRegistry.ts)
- [`backend/src/utils/wasteFilters.ts`](../backend/src/utils/wasteFilters.ts)
- [`backend/src/utils/wasteTrends.ts`](../backend/src/utils/wasteTrends.ts)
- [`backend/src/utils/wasteWeights.ts`](../backend/src/utils/wasteWeights.ts) **Shared with Dashboard, Reports, Public Transparency**
- [`backend/src/utils/kpiHistory.ts`](../backend/src/utils/kpiHistory.ts)
- [`backend/src/types/kpi.ts`](../backend/src/types/kpi.ts)
- [`backend/src/routes/dataManagementRouter.ts`](../backend/src/routes/dataManagementRouter.ts) **Shared with Dashboard, Public Transparency**
- [`backend/src/controllers/dataManagementController.ts`](../backend/src/controllers/dataManagementController.ts) **Shared with Dashboard, Public Transparency**
- [`backend/src/services/dataManagementService.ts`](../backend/src/services/dataManagementService.ts) **Shared with Dashboard, Public Transparency**

### Database migrations (1)

- [`backend/db/migrations/20261222_ai_conversations.sql`](../backend/db/migrations/20261222_ai_conversations.sql)

### Tests (14)

- [`frontend/src/test/component/AiAssistant.test.tsx`](../frontend/src/test/component/AiAssistant.test.tsx)
- [`backend/src/tests/services/aiAssistantService.test.ts`](../backend/src/tests/services/aiAssistantService.test.ts)
- [`backend/src/tests/routes/aiAssistantRouter.test.ts`](../backend/src/tests/routes/aiAssistantRouter.test.ts)
- [`backend/src/tests/conversationIntegration.mjs`](../backend/src/tests/conversationIntegration.mjs)
- [`backend/src/tests/services/wasteAnalyticsService.test.ts`](../backend/src/tests/services/wasteAnalyticsService.test.ts)
- [`backend/src/tests/services/responseTemplateService.test.ts`](../backend/src/tests/services/responseTemplateService.test.ts)
- [`backend/src/tests/services/kpiService.test.ts`](../backend/src/tests/services/kpiService.test.ts)
- [`backend/src/tests/utils/kpiHistory.test.ts`](../backend/src/tests/utils/kpiHistory.test.ts)
- [`backend/src/tests/utils/analyticalCalculations.test.ts`](../backend/src/tests/utils/analyticalCalculations.test.ts)
- [`backend/src/tests/utils/wasteAnalytics.test.ts`](../backend/src/tests/utils/wasteAnalytics.test.ts)
- [`backend/src/tests/utils/advancedAnalytics.test.ts`](../backend/src/tests/utils/advancedAnalytics.test.ts)
- [`backend/src/tests/wasteAnalyticsIntegration.mjs`](../backend/src/tests/wasteAnalyticsIntegration.mjs)
- [`backend/src/tests/clarificationCheck.mjs`](../backend/src/tests/clarificationCheck.mjs)
- [`backend/src/tests/utils/wasteWeights.test.ts`](../backend/src/tests/utils/wasteWeights.test.ts) **Shared with Dashboard, Reports, Public Transparency**

## Data Submission (Upload CSV) (23 implementation and asset files, 4 tests)

The CSV upload tab (`/submit?tab=upload`) parses and validates headers and rows in DataSubmission.tsx. It assigns a batch ID and sends valid records individually through the shared submission API, which persists records, logs audit events and evaluates anomalies. The page also contains manual entry and history features.

### Frontend (3)

- [`frontend/src/pages/DataSubmission.tsx`](../frontend/src/pages/DataSubmission.tsx)
- [`frontend/src/services/submissionService.ts`](../frontend/src/services/submissionService.ts)
- [`frontend/src/utils/dashboardCache.ts`](../frontend/src/utils/dashboardCache.ts) **Shared with Dashboard, Account Settings (Accounts & Roles)**

### Backend (11)

- [`backend/src/routes/submissionRouter.ts`](../backend/src/routes/submissionRouter.ts)
- [`backend/src/controllers/submissionController.ts`](../backend/src/controllers/submissionController.ts)
- [`backend/src/services/submissionService.ts`](../backend/src/services/submissionService.ts)
- [`backend/src/services/submissionAnomalyService.ts`](../backend/src/services/submissionAnomalyService.ts)
- [`backend/src/services/AIService.ts`](../backend/src/services/AIService.ts)
- [`backend/src/services/auditService.ts`](../backend/src/services/auditService.ts)
- [`backend/src/types/wasteSubmission.ts`](../backend/src/types/wasteSubmission.ts)
- [`backend/src/types/submissionAnomaly.ts`](../backend/src/types/submissionAnomaly.ts)
- [`backend/src/types/ai.ts`](../backend/src/types/ai.ts)
- [`backend/src/types/auditLog.ts`](../backend/src/types/auditLog.ts)
- [`backend/src/utils/normalizeMainDisposalMethod.ts`](../backend/src/utils/normalizeMainDisposalMethod.ts)

### Anomaly detection service (6)

- [`ai-service/main.py`](../ai-service/main.py)
- [`ai-service/routers/anomaly_ai_router.py`](../ai-service/routers/anomaly_ai_router.py)
- [`ai-service/services/anomaly_ai_service.py`](../ai-service/services/anomaly_ai_service.py)
- [`ai-service/schemas/anomaly.py`](../ai-service/schemas/anomaly.py)
- [`ai-service/schemas/error.py`](../ai-service/schemas/error.py)
- [`ai-service/waste_anomaly_model.pkl`](../ai-service/waste_anomaly_model.pkl)

### CSV template assets (3)

- [`frontend/public/template.zip`](../frontend/public/template.zip)
- [`upload_template.csv`](../upload_template.csv)
- [`description.txt`](../description.txt)

### Tests (4)

- [`backend/src/tests/services/submissionService.test.ts`](../backend/src/tests/services/submissionService.test.ts)
- [`backend/src/tests/services/submissionAnomalyService.test.ts`](../backend/src/tests/services/submissionAnomalyService.test.ts)
- [`backend/src/tests/services/AIService.test.ts`](../backend/src/tests/services/AIService.test.ts)
- [`backend/src/tests/services/auditService.test.ts`](../backend/src/tests/services/auditService.test.ts)

## Reports (39 implementation and asset files, 9 tests)

Report template management, placeholder validation, waste data aggregation, charts, DOCX generation, downloads and artifact maintenance (`/reports`).

### Frontend (9)

- [`frontend/src/pages/Reports.tsx`](../frontend/src/pages/Reports.tsx)
- [`frontend/src/components/reports/ReportTemplateUpload.tsx`](../frontend/src/components/reports/ReportTemplateUpload.tsx)
- [`frontend/src/components/reports/ReportPlaceholderReference.tsx`](../frontend/src/components/reports/ReportPlaceholderReference.tsx)
- [`frontend/src/hooks/useReports.ts`](../frontend/src/hooks/useReports.ts)
- [`frontend/src/services/reportService.ts`](../frontend/src/services/reportService.ts)
- [`frontend/src/config/reportPlaceholderCatalog.ts`](../frontend/src/config/reportPlaceholderCatalog.ts)
- [`frontend/src/types/report.ts`](../frontend/src/types/report.ts)
- [`frontend/src/utils/reportDownload.ts`](../frontend/src/utils/reportDownload.ts)
- [`frontend/src/styles/reports.css`](../frontend/src/styles/reports.css)

### Backend (28)

- [`backend/src/routes/reportRouter.ts`](../backend/src/routes/reportRouter.ts)
- [`backend/src/controllers/reportController.ts`](../backend/src/controllers/reportController.ts)
- [`backend/src/services/reportService.ts`](../backend/src/services/reportService.ts)
- [`backend/src/services/reportTemplateService.ts`](../backend/src/services/reportTemplateService.ts)
- [`backend/src/services/reportStorageService.ts`](../backend/src/services/reportStorageService.ts)
- [`backend/src/services/reportMaintenanceService.ts`](../backend/src/services/reportMaintenanceService.ts)
- [`backend/src/services/reportExecutionService.ts`](../backend/src/services/reportExecutionService.ts)
- [`backend/src/services/reportDocumentService.ts`](../backend/src/services/reportDocumentService.ts)
- [`backend/src/services/reportDataService.ts`](../backend/src/services/reportDataService.ts)
- [`backend/src/services/reportChartService.ts`](../backend/src/services/reportChartService.ts)
- [`backend/src/services/reportAccessService.ts`](../backend/src/services/reportAccessService.ts)
- [`backend/src/repositories/reportTemplateRepository.ts`](../backend/src/repositories/reportTemplateRepository.ts)
- [`backend/src/repositories/reportGenerationRepository.ts`](../backend/src/repositories/reportGenerationRepository.ts)
- [`backend/src/workers/reportGenerationWorker.ts`](../backend/src/workers/reportGenerationWorker.ts)
- [`backend/src/validators/reportTemplateValidator.ts`](../backend/src/validators/reportTemplateValidator.ts)
- [`backend/src/validators/reportRequestValidator.ts`](../backend/src/validators/reportRequestValidator.ts)
- [`backend/src/validators/reportPlaceholderValidator.ts`](../backend/src/validators/reportPlaceholderValidator.ts)
- [`backend/src/middleware/reportUpload.ts`](../backend/src/middleware/reportUpload.ts)
- [`backend/src/middleware/reportRequestGuard.ts`](../backend/src/middleware/reportRequestGuard.ts)
- [`backend/src/middleware/reportGenerationGuard.ts`](../backend/src/middleware/reportGenerationGuard.ts)
- [`backend/src/config/reportConfig.ts`](../backend/src/config/reportConfig.ts)
- [`backend/src/config/reportPlaceholderCatalog.ts`](../backend/src/config/reportPlaceholderCatalog.ts)
- [`backend/src/config/cleanupCron.ts`](../backend/src/config/cleanupCron.ts)
- [`backend/src/utils/reportTemplateHash.ts`](../backend/src/utils/reportTemplateHash.ts)
- [`backend/src/utils/reportFilename.ts`](../backend/src/utils/reportFilename.ts)
- [`backend/src/utils/reportCalculations.ts`](../backend/src/utils/reportCalculations.ts)
- [`backend/src/utils/wasteWeights.ts`](../backend/src/utils/wasteWeights.ts) **Shared with Dashboard, AI Assistant, Public Transparency**
- [`backend/src/types/report.ts`](../backend/src/types/report.ts)

### Database migrations (2)

- [`backend/db/migrations/20261219_report_module.sql`](../backend/db/migrations/20261219_report_module.sql)
- [`backend/db/migrations/20261219_report_template_filename.sql`](../backend/db/migrations/20261219_report_template_filename.sql)

### Tests (9)

- [`frontend/src/test/component/ReportsCache.test.tsx`](../frontend/src/test/component/ReportsCache.test.tsx)
- [`frontend/tests/reportHttp.test.mjs`](../frontend/tests/reportHttp.test.mjs)
- [`backend/src/tests/controllers/reportController.test.ts`](../backend/src/tests/controllers/reportController.test.ts)
- [`backend/src/tests/reportTemplateValidation.test.ts`](../backend/src/tests/reportTemplateValidation.test.ts)
- [`backend/src/tests/reportExecution.test.ts`](../backend/src/tests/reportExecution.test.ts)
- [`backend/src/tests/reportDocument.test.ts`](../backend/src/tests/reportDocument.test.ts)
- [`backend/src/tests/reportIntegration.mjs`](../backend/src/tests/reportIntegration.mjs)
- [`backend/src/tests/config/cleanupCron.test.ts`](../backend/src/tests/config/cleanupCron.test.ts)
- [`backend/src/tests/utils/wasteWeights.test.ts`](../backend/src/tests/utils/wasteWeights.test.ts) **Shared with Dashboard, AI Assistant, Public Transparency**

## Public Transparency (15 implementation and asset files, 4 tests)

Public dashboard configuration and category visibility (`/transparency`), public waste statistics and charts (`/public-dashboard`).

### Frontend (7)

- [`frontend/src/pages/PublicTransparency.tsx`](../frontend/src/pages/PublicTransparency.tsx)
- [`frontend/src/pages/PublicDashboard.tsx`](../frontend/src/pages/PublicDashboard.tsx)
- [`frontend/src/styles/App.css`](../frontend/src/styles/App.css) **Shared with Dashboard**
- [`frontend/src/services/configService.ts`](../frontend/src/services/configService.ts) **Shared with Account Settings (Accounts & Roles)**
- [`frontend/src/services/dataManagementService.ts`](../frontend/src/services/dataManagementService.ts) **Shared with Dashboard, AI Assistant**
- [`frontend/src/utils/dashboardSummary.ts`](../frontend/src/utils/dashboardSummary.ts) **Shared with Dashboard**
- [`frontend/src/types/dashboardSummary.ts`](../frontend/src/types/dashboardSummary.ts) **Shared with Dashboard**

### Backend (8)

- [`backend/src/routes/configRouter.ts`](../backend/src/routes/configRouter.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/controllers/configController.ts`](../backend/src/controllers/configController.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/services/configService.ts`](../backend/src/services/configService.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/routes/dataManagementRouter.ts`](../backend/src/routes/dataManagementRouter.ts) **Shared with Dashboard, AI Assistant**
- [`backend/src/controllers/dataManagementController.ts`](../backend/src/controllers/dataManagementController.ts) **Shared with Dashboard, AI Assistant**
- [`backend/src/services/dataManagementService.ts`](../backend/src/services/dataManagementService.ts) **Shared with Dashboard, AI Assistant**
- [`backend/src/types/dashboardSummary.ts`](../backend/src/types/dashboardSummary.ts) **Shared with Dashboard**
- [`backend/src/utils/wasteWeights.ts`](../backend/src/utils/wasteWeights.ts) **Shared with Dashboard, AI Assistant, Reports**

### Tests (4)

- [`frontend/src/test/component/PublicTransparencyCache.test.tsx`](../frontend/src/test/component/PublicTransparencyCache.test.tsx)
- [`frontend/tests/dashboardSummaryHttp.test.mjs`](../frontend/tests/dashboardSummaryHttp.test.mjs) **Shared with Dashboard**
- [`backend/src/tests/controllers/dashboardSummary.test.ts`](../backend/src/tests/controllers/dashboardSummary.test.ts) **Shared with Dashboard**
- [`backend/src/tests/utils/wasteWeights.test.ts`](../backend/src/tests/utils/wasteWeights.test.ts) **Shared with Dashboard, AI Assistant, Reports**

## Account Settings (Accounts & Roles) (17 implementation and asset files, 2 tests)

Account provisioning, modification, deletion, role assignment and role-based access control (`/settings`).

### Frontend (9)

- [`frontend/src/pages/ManageAccounts.tsx`](../frontend/src/pages/ManageAccounts.tsx)
- [`frontend/src/services/userService.ts`](../frontend/src/services/userService.ts) **Shared with Dashboard**
- [`frontend/src/services/configService.ts`](../frontend/src/services/configService.ts) **Shared with Public Transparency**
- [`frontend/src/constants/permissions.ts`](../frontend/src/constants/permissions.ts) **Shared with Shared infrastructure**
- [`frontend/src/context/AuthContext.tsx`](../frontend/src/context/AuthContext.tsx) **Shared with Shared infrastructure**
- [`frontend/src/components/ProtectedRoute.tsx`](../frontend/src/components/ProtectedRoute.tsx) **Shared with Shared infrastructure**
- [`frontend/src/components/filter/FilterDropdown.tsx`](../frontend/src/components/filter/FilterDropdown.tsx)
- [`frontend/src/components/filter/FilterValueInput.tsx`](../frontend/src/components/filter/FilterValueInput.tsx)
- [`frontend/src/utils/dashboardCache.ts`](../frontend/src/utils/dashboardCache.ts) **Shared with Dashboard, Data Submission (Upload CSV)**

### Backend (8)

- [`backend/src/routes/userRoutes.ts`](../backend/src/routes/userRoutes.ts) **Shared with Dashboard**
- [`backend/src/controllers/userController.ts`](../backend/src/controllers/userController.ts) **Shared with Dashboard**
- [`backend/src/services/userService.ts`](../backend/src/services/userService.ts) **Shared with Dashboard**
- [`backend/src/models/userModel.ts`](../backend/src/models/userModel.ts) **Shared with Dashboard**
- [`backend/src/routes/configRouter.ts`](../backend/src/routes/configRouter.ts) **Shared with Public Transparency**
- [`backend/src/controllers/configController.ts`](../backend/src/controllers/configController.ts) **Shared with Public Transparency**
- [`backend/src/services/configService.ts`](../backend/src/services/configService.ts) **Shared with Public Transparency**
- [`backend/src/middleware/authMiddleware.ts`](../backend/src/middleware/authMiddleware.ts) **Shared with Shared infrastructure**

### Tests (2)

- [`frontend/src/test/component/AccountSettingsCache.test.tsx`](../frontend/src/test/component/AccountSettingsCache.test.tsx)
- [`frontend/src/test/component/AppSidebar.test.tsx`](../frontend/src/test/component/AppSidebar.test.tsx)

## Shared infrastructure (20 files)

Application routing, authentication, API communication, session state, cache, layout, database access and error handling support the requested modules.

### Frontend (12)

- [`frontend/src/routes/AppRoutes.tsx`](../frontend/src/routes/AppRoutes.tsx)
- [`frontend/src/services/apiFetch.ts`](../frontend/src/services/apiFetch.ts)
- [`frontend/src/context/AuthContext.tsx`](../frontend/src/context/AuthContext.tsx) **Shared with Account Settings (Accounts & Roles)**
- [`frontend/src/context/NotificationContext.tsx`](../frontend/src/context/NotificationContext.tsx)
- [`frontend/src/hooks/useSessionStorageState.ts`](../frontend/src/hooks/useSessionStorageState.ts)
- [`frontend/src/utils/sessionStorage.ts`](../frontend/src/utils/sessionStorage.ts)
- [`frontend/src/utils/queryClient.ts`](../frontend/src/utils/queryClient.ts)
- [`frontend/src/components/AppSidebar.tsx`](../frontend/src/components/AppSidebar.tsx)
- [`frontend/src/layouts/MainLayout.tsx`](../frontend/src/layouts/MainLayout.tsx)
- [`frontend/src/components/ProtectedRoute.tsx`](../frontend/src/components/ProtectedRoute.tsx) **Shared with Account Settings (Accounts & Roles)**
- [`frontend/src/constants/permissions.ts`](../frontend/src/constants/permissions.ts) **Shared with Account Settings (Accounts & Roles)**
- [`frontend/src/config/supabaseClient.ts`](../frontend/src/config/supabaseClient.ts)

### Backend (8)

- [`backend/src/server.ts`](../backend/src/server.ts)
- [`backend/src/db/schema.ts`](../backend/src/db/schema.ts)
- [`backend/src/config/databaseConnection.ts`](../backend/src/config/databaseConnection.ts)
- [`backend/src/middleware/authMiddleware.ts`](../backend/src/middleware/authMiddleware.ts) **Shared with Account Settings (Accounts & Roles)**
- [`backend/src/utils/applicationError.ts`](../backend/src/utils/applicationError.ts)
- [`backend/src/middleware/errorHandler.ts`](../backend/src/middleware/errorHandler.ts)
- [`backend/src/utils/logger.ts`](../backend/src/utils/logger.ts)
- [`backend/src/middleware/requestLogger.ts`](../backend/src/middleware/requestLogger.ts)
