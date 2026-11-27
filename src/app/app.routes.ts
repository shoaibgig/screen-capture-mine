import { Routes } from '@angular/router';
import { roleGuard, staffGuard } from './core/auth';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', loadComponent: () => import('./auth/login/login.component').then(m => m.LoginComponent), title: 'Sign in · SceneCapture' },
  { path: 'party-access', loadComponent: () => import('./auth/party-access/party-access.component').then(m => m.PartyAccessComponent), title: 'Open your statement · SceneCapture' },
  {
    path: 'party/:token', loadComponent: () => import('./party/party-layout/party-layout.component').then(m => m.PartyLayoutComponent),
    children: [
      { path: '', loadComponent: () => import('./party/party-landing/party-landing.component').then(m => m.PartyLandingComponent), title: 'Your accident statement' },
      { path: 'form', loadComponent: () => import('./party/party-form/party-form.component').then(m => m.PartyFormComponent), title: 'Your accident statement' },
      { path: 'done', loadComponent: () => import('./party/party-done/party-done.component').then(m => m.PartyDoneComponent), title: 'Statement submitted' },
    ],
  },
  {
    path: '', canActivate: [staffGuard], loadComponent: () => import('./layout/staff-layout/staff-layout.component').then(m => m.StaffLayoutComponent),
    children: [
      { path: 'dashboard', canActivate: [roleGuard('Adjuster')], loadComponent: () => import('./dashboard/dashboard/dashboard.component').then(m => m.DashboardComponent), title: 'Claims · SceneCapture' },
      { path: 'claims/new', canActivate: [roleGuard('Adjuster')], loadComponent: () => import('./claims/create-claim/create-claim.component').then(m => m.CreateClaimComponent), title: 'Create claim · SceneCapture' },
      {
        path: 'claims/:id', canActivate: [roleGuard('Adjuster')], loadComponent: () => import('./claims/claim-layout/claim-layout.component').then(m => m.ClaimLayoutComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'scenecapture' },
          { path: 'details', loadComponent: () => import('./claims/claim-details/claim-details.component').then(m => m.ClaimDetailsComponent), title: 'Claim details · SceneCapture' },
          { path: 'scenecapture', loadComponent: () => import('./claims/claim-scenecapture/claim-scenecapture.component').then(m => m.ClaimSceneCaptureComponent), title: 'SceneCapture · SceneCapture' },
          { path: 'diaries', loadComponent: () => import('./claims/claim-diaries/claim-diaries.component').then(m => m.ClaimDiariesComponent), title: 'Diaries · SceneCapture' },
          { path: 'files', loadComponent: () => import('./claims/claim-files/claim-files.component').then(m => m.ClaimFilesComponent), title: 'Files & documents · SceneCapture' },
        ],
      },
      { path: 'setup/lov', canActivate: [roleGuard('Admin')], loadComponent: () => import('./admin/lov-setup/lov-setup.component').then(m => m.LovSetupComponent), title: 'LOV setup · SceneCapture' },
      { path: 'setup/groups', canActivate: [roleGuard('Admin')], loadComponent: () => import('./admin/group-setup/group-setup.component').then(m => m.GroupSetupComponent), title: 'Insurer group setup · SceneCapture' },
      { path: 'setup/scenecapture', canActivate: [roleGuard('Admin')], loadComponent: () => import('./admin/sc-setup/sc-setup.component').then(m => m.ScSetupComponent), title: 'SceneCapture setup · SceneCapture' },
      { path: 'users', canActivate: [roleGuard('Admin')], loadComponent: () => import('./admin/users/users.component').then(m => m.UsersComponent), title: 'User management · SceneCapture' },
      { path: 'notifications', loadComponent: () => import('./notifications/notification-settings/notification-settings.component').then(m => m.NotificationSettingsComponent), title: 'Notifications settings · SceneCapture' },
      { path: 'forbidden', loadComponent: () => import('./layout/forbidden/forbidden.component').then(m => m.ForbiddenComponent) },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
