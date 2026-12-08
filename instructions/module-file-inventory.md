# Module file inventory

This inventory covers the frontend and backend implementation files used for the previous module counts. It includes whole files and excludes tests, documentation, diagrams, upload templates, and app-wide infrastructure.

**29 distinct files.** The five files marked **Shared** appear under both Dashboard and Public Transparency.

## Dashboard (6 files)

- [`frontend/src/pages/Dashboard.tsx`](../frontend/src/pages/Dashboard.tsx)
- [`frontend/src/styles/App.css`](../frontend/src/styles/App.css) **Shared with Public Transparency**
- [`frontend/src/services/dataManagementService.ts`](../frontend/src/services/dataManagementService.ts) **Shared with Public Transparency**
- [`backend/src/routes/dataManagementRouter.ts`](../backend/src/routes/dataManagementRouter.ts) **Shared with Public Transparency**
- [`backend/src/controllers/dataManagementController.ts`](../backend/src/controllers/dataManagementController.ts) **Shared with Public Transparency**
- [`backend/src/services/dataManagementService.ts`](../backend/src/services/dataManagementService.ts) **Shared with Public Transparency**

## Authentication (8 files)

- [`frontend/src/pages/Login.tsx`](../frontend/src/pages/Login.tsx)
- [`frontend/src/pages/ForgotPassword.tsx`](../frontend/src/pages/ForgotPassword.tsx)
- [`frontend/src/pages/ResetPassword.tsx`](../frontend/src/pages/ResetPassword.tsx)
- [`frontend/src/context/AuthContext.tsx`](../frontend/src/context/AuthContext.tsx)
- [`frontend/src/services/authService.ts`](../frontend/src/services/authService.ts)
- [`frontend/src/components/ProtectedRoute.tsx`](../frontend/src/components/ProtectedRoute.tsx)
- [`frontend/src/config/supabaseClient.ts`](../frontend/src/config/supabaseClient.ts)
- [`backend/src/middleware/authMiddleware.ts`](../backend/src/middleware/authMiddleware.ts)

## Bulk Upload (9 files)

`DataSubmission.tsx` also handles manual entry. The submission API is used by both entry methods.

- [`frontend/src/pages/DataSubmission.tsx`](../frontend/src/pages/DataSubmission.tsx)
- [`frontend/src/hooks/useColumnConfig.ts`](../frontend/src/hooks/useColumnConfig.ts)
- [`frontend/src/types/FieldConfig.ts`](../frontend/src/types/FieldConfig.ts)
- [`frontend/src/services/submissionService.ts`](../frontend/src/services/submissionService.ts)
- [`backend/src/routes/submissionRouter.ts`](../backend/src/routes/submissionRouter.ts)
- [`backend/src/controllers/submissionController.ts`](../backend/src/controllers/submissionController.ts)
- [`backend/src/services/submissionService.ts`](../backend/src/services/submissionService.ts)
- [`backend/src/types/wasteSubmission.ts`](../backend/src/types/wasteSubmission.ts)
- [`backend/src/utils/normalizeMainDisposalMethod.ts`](../backend/src/utils/normalizeMainDisposalMethod.ts)

## Public Transparency (11 files)

- [`frontend/src/pages/PublicDashboard.tsx`](../frontend/src/pages/PublicDashboard.tsx)
- [`frontend/src/pages/PublicTransparency.tsx`](../frontend/src/pages/PublicTransparency.tsx)
- [`frontend/src/styles/App.css`](../frontend/src/styles/App.css) **Shared with Dashboard**
- [`frontend/src/services/dataManagementService.ts`](../frontend/src/services/dataManagementService.ts) **Shared with Dashboard**
- [`backend/src/routes/dataManagementRouter.ts`](../backend/src/routes/dataManagementRouter.ts) **Shared with Dashboard**
- [`backend/src/controllers/dataManagementController.ts`](../backend/src/controllers/dataManagementController.ts) **Shared with Dashboard**
- [`backend/src/services/dataManagementService.ts`](../backend/src/services/dataManagementService.ts) **Shared with Dashboard**
- [`frontend/src/services/configService.ts`](../frontend/src/services/configService.ts)
- [`backend/src/routes/configRouter.ts`](../backend/src/routes/configRouter.ts)
- [`backend/src/controllers/configController.ts`](../backend/src/controllers/configController.ts)
- [`backend/src/services/configService.ts`](../backend/src/services/configService.ts)
