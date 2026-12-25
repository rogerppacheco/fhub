from django.urls import path

from crm_app.platform_telefonia_api import (
    PlatformTenantTelefoniaTesteView,
    PlatformTenantTelefoniaView,
)

from .platform_views import (
    PlatformAuditLogListView,
    PlatformBillingCheckoutLinkView,
    PlatformBillingInvoiceSubscriptionView,
    PlatformBillingInvoicesView,
    PlatformBillingOneTimeChargeView,
    PlatformBillingStripeStatusView,
    PlatformBillingTenantUsagePreviewView,
    PlatformBillingWebhooksView,
    PlatformDashboardView,
    PlatformImpersonationEndView,
    PlatformImpersonationStartView,
    PlatformPlanDetailView,
    PlatformPlanSyncStripeView,
    PlatformPlansView,
    PlatformTeamDetailView,
    PlatformTeamPromoteView,
    PlatformTeamView,
    PlatformTenantDetailView,
    PlatformTenantStatusActionView,
    PlatformTenantUserResetPasswordView,
    PlatformTenantUsersView,
    PlatformTenantUserUnlockView,
    PlatformTenantsView,
)

urlpatterns = [
    path('dashboard/', PlatformDashboardView.as_view(), name='platform_dashboard'),
    path('tenants/', PlatformTenantsView.as_view(), name='platform_tenants'),
    path(
        'tenants/<str:tenant_ref>/telefonia/',
        PlatformTenantTelefoniaView.as_view(),
        name='platform_tenant_telefonia',
    ),
    path(
        'tenants/<str:tenant_ref>/telefonia/testar/',
        PlatformTenantTelefoniaTesteView.as_view(),
        name='platform_tenant_telefonia_testar',
    ),
    path('tenants/<slug:slug>/', PlatformTenantDetailView.as_view(), name='platform_tenant_detail'),
    path(
        'tenants/<slug:slug>/suspend/',
        PlatformTenantStatusActionView.as_view(),
        {'acao': 'suspend'},
        name='platform_tenant_suspend',
    ),
    path(
        'tenants/<slug:slug>/activate/',
        PlatformTenantStatusActionView.as_view(),
        {'acao': 'activate'},
        name='platform_tenant_activate',
    ),
    path(
        'tenants/<slug:slug>/cancel/',
        PlatformTenantStatusActionView.as_view(),
        {'acao': 'cancel'},
        name='platform_tenant_cancel',
    ),
    path(
        'tenants/<slug:slug>/users/',
        PlatformTenantUsersView.as_view(),
        name='platform_tenant_users',
    ),
    path(
        'tenants/<slug:slug>/users/<int:user_id>/reset-password/',
        PlatformTenantUserResetPasswordView.as_view(),
        name='platform_tenant_user_reset_password',
    ),
    path(
        'tenants/<slug:slug>/users/<int:user_id>/unlock/',
        PlatformTenantUserUnlockView.as_view(),
        name='platform_tenant_user_unlock',
    ),
    path('plans/', PlatformPlansView.as_view(), name='platform_plans'),
    path('plans/<int:pk>/', PlatformPlanDetailView.as_view(), name='platform_plan_detail'),
    path('plans/<int:pk>/sync-stripe/', PlatformPlanSyncStripeView.as_view(), name='platform_plan_sync_stripe'),
    path('team/', PlatformTeamView.as_view(), name='platform_team'),
    path('team/promote/', PlatformTeamPromoteView.as_view(), name='platform_team_promote'),
    path('team/<int:pk>/', PlatformTeamDetailView.as_view(), name='platform_team_detail'),
    path('impersonation/start/', PlatformImpersonationStartView.as_view(), name='platform_impersonation_start'),
    path('impersonation/end/', PlatformImpersonationEndView.as_view(), name='platform_impersonation_end'),
    path('audit-logs/', PlatformAuditLogListView.as_view(), name='platform_audit_logs'),
    path('billing/stripe-status/', PlatformBillingStripeStatusView.as_view(), name='platform_billing_stripe_status'),
    path('billing/invoices/', PlatformBillingInvoicesView.as_view(), name='platform_billing_invoices'),
    path(
        'billing/tenants/<slug:slug>/checkout-link/',
        PlatformBillingCheckoutLinkView.as_view(),
        name='platform_billing_checkout_link',
    ),
    path(
        'billing/tenants/<slug:slug>/invoice-subscription/',
        PlatformBillingInvoiceSubscriptionView.as_view(),
        name='platform_billing_invoice_subscription',
    ),
    path(
        'billing/tenants/<slug:slug>/one-time-charge/',
        PlatformBillingOneTimeChargeView.as_view(),
        name='platform_billing_one_time_charge',
    ),
    path(
        'billing/tenants/<slug:slug>/usage-preview/',
        PlatformBillingTenantUsagePreviewView.as_view(),
        name='platform_billing_tenant_usage_preview',
    ),
    path('billing/webhooks/', PlatformBillingWebhooksView.as_view(), name='platform_billing_webhooks'),
]
