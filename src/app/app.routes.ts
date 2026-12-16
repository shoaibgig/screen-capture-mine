import { Routes, UrlSegment } from '@angular/router';
import { unsavedGuard } from './core/dirty';
import { claimGuard, firstSignInGuard, loggedOutGuard, permissionGuard, roleGuard, staffGuard } from './core/auth';

const partyChildren: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./party/party-landing/party-landing.component').then((m) => m.PartyLandingComponent),
    title: 'Your accident statement',
  },
  {
    path: 'form',
    loadComponent: () =>
      import('./party/party-form/party-form.component').then((m) => m.PartyFormComponent),
    title: 'Your accident statement',
  },
  {
    path: 'done',
    loadComponent: () =>
      import('./party/party-done/party-done.component').then((m) => m.PartyDoneComponent),
    title: 'Statement submitted',
  },
];
const partyLayout = () =>
  import('./party/party-layout/party-layout.component').then((m) => m.PartyLayoutComponent);

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    canActivate: [loggedOutGuard],
    loadComponent: () => import('./auth/login/login.component').then((m) => m.LoginComponent),
    title: 'Sign in · SceneCapture',
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./auth/password/forgot-password.component').then((m) => m.ForgotPasswordComponent),
    title: 'Forgot password · SceneCapture',
  },
  {
    path: 'reset-password/:token',
    loadComponent: () =>
      import('./auth/password/set-password.component').then((m) => m.SetPasswordComponent),
    title: 'Set password · SceneCapture',
  },
  {
    path: 'set-password',
    canActivate: [firstSignInGuard],
    loadComponent: () =>
      import('./auth/password/set-password.component').then((m) => m.SetPasswordComponent),
    title: 'Set password · SceneCapture',
  },
  {
    path: 'demo-mailbox',
    loadComponent: () => import('./auth/mailbox/mailbox.component').then((m) => m.MailboxComponent),
    title: 'Demo mailbox · SceneCapture',
  },
  {
    path: 'party-access',
    loadComponent: () =>
      import('./auth/party-access/party-access.component').then((m) => m.PartyAccessComponent),
    title: 'Open your statement · SceneCapture',
  },
  // Party secure link. "/p/…" is the short link sent in messages.
  { path: 'party/:token', loadComponent: partyLayout, children: partyChildren },
  { path: 'p/:token', loadComponent: partyLayout, children: partyChildren },
  {
    path: '',
    canActivate: [staffGuard],
    loadComponent: () =>
      import('./layout/staff-layout/staff-layout.component').then((m) => m.StaffLayoutComponent),
    children: [
      {
        // "/organisations" and "/organisations/:id" (an organisation's panel) share one page.
        matcher: (segs) =>
          segs[0]?.path === 'organisations' && segs.length <= 2
            ? { consumed: segs, posParams: (segs[1] ? { id: segs[1] } : {}) as Record<string, UrlSegment> }
            : null,
        canActivate: [roleGuard('GSA')],
        loadComponent: () =>
          import('./admin/organisations/organisations.component').then(
            (m) => m.OrganisationsComponent,
          ),
        title: 'Organisation Dashboard · SceneCapture',
      },
      {
        path: 'dashboard',
        canActivate: [permissionGuard('View claim')],
        loadComponent: () =>
          import('./dashboard/claims-dashboard/claims-dashboard.component').then(
            (m) => m.ClaimsDashboardComponent,
          ),
        title: 'Claims dashboard · SceneCapture',
      },
      {
        path: 'scenecapture-dashboard',
        canActivate: [permissionGuard('View SceneCapture tab')],
        loadComponent: () =>
          import('./dashboard/sc-dashboard/sc-dashboard.component').then(
            (m) => m.ScDashboardComponent,
          ),
        title: 'SceneCapture dashboard · SceneCapture',
      },
      {
        path: 'claims/new',
        canActivate: [permissionGuard('Create claim')],
        canDeactivate: [unsavedGuard],
        loadComponent: () =>
          import('./claims/create-claim/create-claim.component').then(
            (m) => m.CreateClaimComponent,
          ),
        title: 'Create claim · SceneCapture',
      },
      {
        path: 'claims/bulk',
        canActivate: [permissionGuard('Create claim')],
        canDeactivate: [unsavedGuard],
        loadComponent: () =>
          import('./claims/create-claim/create-claim.component').then(
            (m) => m.CreateClaimComponent,
          ),
        data: { bulk: true },
        title: 'Bulk upload · SceneCapture',
      },
      {
        path: 'claims/:id',
        canActivate: [permissionGuard('View claim'), claimGuard],
        loadComponent: () =>
          import('./claims/claim-layout/claim-layout.component').then(
            (m) => m.ClaimLayoutComponent,
          ),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'details' },
          {
            path: 'details',
            loadComponent: () =>
              import('./claims/claim-details/claim-details.component').then(
                (m) => m.ClaimDetailsComponent,
              ),
            title: 'Claim details · SceneCapture',
          },
          {
            path: 'scenecapture',
            loadComponent: () =>
              import('./claims/claim-scenecapture/claim-scenecapture.component').then(
                (m) => m.ClaimSceneCaptureComponent,
              ),
            title: 'Claim · SceneCapture',
          },
          {
            path: 'diaries',
            loadComponent: () =>
              import('./claims/claim-diaries/claim-diaries.component').then(
                (m) => m.ClaimDiariesComponent,
              ),
            title: 'Diaries · SceneCapture',
          },
          {
            path: 'files',
            loadComponent: () =>
              import('./claims/claim-files/claim-files.component').then(
                (m) => m.ClaimFilesComponent,
              ),
            title: 'Files & documents · SceneCapture',
          },
        ],
      },
      {
        path: 'setup/lov',
        canActivate: [roleGuard('GSA')],
        loadComponent: () =>
          import('./admin/lov-setup/lov-setup.component').then((m) => m.LovSetupComponent),
        title: 'LOV Setup · SceneCapture',
      },
      {
        path: 'setup/groups',
        canActivate: [roleGuard('GSA', 'Party Admin')],
        loadComponent: () =>
          import('./admin/group-setup/group-setup.component').then((m) => m.GroupSetupComponent),
        title: 'Insurer group setup · SceneCapture',
      },
      {
        path: 'setup/scenecapture',
        canActivate: [permissionGuard('Manage SceneCapture setup')],
        canDeactivate: [unsavedGuard],
        loadComponent: () =>
          import('./admin/sc-setup/sc-setup.component').then((m) => m.ScSetupComponent),
        title: 'SceneCapture setup · SceneCapture',
      },
      {
        path: 'users',
        canActivate: [roleGuard('GSA', 'Party Admin')],
        loadComponent: () => import('./admin/users/users.component').then((m) => m.UsersComponent),
        title: 'User management · SceneCapture',
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./notifications/notification-settings/notification-settings.component').then(
            (m) => m.NotificationSettingsComponent,
          ),
        title: 'Notifications settings · SceneCapture',
      },
      {
        path: 'forbidden',
        loadComponent: () =>
          import('./layout/forbidden/forbidden.component').then((m) => m.ForbiddenComponent),
        title: 'No access · SceneCapture',
      },
      // Unknown URLs: signed-out users go to sign in (staffGuard); signed-in users see "not found".
      {
        path: '**',
        loadComponent: () =>
          import('./layout/forbidden/forbidden.component').then((m) => m.ForbiddenComponent),
        data: { notFound: true },
        title: 'Page not found · SceneCapture',
      },
    ],
  },
];
